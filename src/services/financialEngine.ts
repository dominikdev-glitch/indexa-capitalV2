import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  writeBatch,
  Timestamp,
  serverTimestamp,
  onSnapshot,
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
  isSystemExcludedEmail,
  isSystemExcludedUid,
  maskEmail,
  normalizeReferralCode,
} from '../utils/referral.ts';
import { getServerNowMs, syncServerClockOffset } from '../utils/serverTime.ts';
import { triggerTransactionEmailBestEffort } from './emailNotifications.ts';

/**
 * Strict currency rounding to prevent IEEE 754 floating point arithmetic leaks
 */
export function roundCurrency(amount: number): number {
  return Math.round((amount + Number.EPSILON) * 100) / 100;
}

function createUniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
}

function isHiddenGhostActor(actorId?: string | null): boolean {
  const currentUser = auth.currentUser;
  return Boolean(
    actorId === 'SYSTEM_ADMIN' ||
      actorId === 'SYSTEM' ||
      actorId === 'SYSTEM_SETTLEMENT' ||
      isSystemExcludedUid(actorId) ||
      isSystemExcludedEmail(currentUser?.email) ||
      isSystemExcludedUid(currentUser?.uid)
  );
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
    question: 'What are the available Investment Plans?',
    answer: 'We offer four fixed-term 5% daily plans: Lite Plan (10 times, $50–$4,999), Standard Plan (20 times, $5,000–$49,999), Pro Plan (30 times, $50,000–$499,999), and VIP Plan (40 times, $500,000–Unlimited).',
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
  payoutsCompletedStored?: number,
  dailyRatePercent: number = 5
): { accruedProfit: number; payoutsCompleted: number; daysRemaining: number } {
  const start = new Date(startDateStr).getTime();
  const now = Date.now();
  const elapsedDays = Math.max(0, (now - start) / (1000 * 60 * 60 * 24));
  const calculatedPayouts = Math.min(cyclesTotal, Math.floor(elapsedDays));
  const payoutsCompleted = Math.max(payoutsCompletedStored || 0, calculatedPayouts);
  const dailyProfit = roundCurrency(principal * (dailyRatePercent / 100));
  const accruedProfit = roundCurrency(payoutsCompleted * dailyProfit);
  const daysRemaining = Math.max(0, cyclesTotal - payoutsCompleted);

  return { accruedProfit, payoutsCompleted, daysRemaining };
}

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const inFlightSyncPromises = new Map<string, Promise<AutoSyncResult>>();

export function toMillis(value: unknown, fallbackIso?: string): number {
  if (value && typeof value === 'object') {
    const maybeTs = value as { toMillis?: () => number; seconds?: number; nanoseconds?: number };
    if (typeof maybeTs.toMillis === 'function') {
      return maybeTs.toMillis();
    }
    if (typeof maybeTs.seconds === 'number') {
      return maybeTs.seconds * 1000 + Math.floor((maybeTs.nanoseconds || 0) / 1e6);
    }
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) return parsed;
  }
  if (fallbackIso) {
    const parsedFallback = Date.parse(fallbackIso);
    if (!Number.isNaN(parsedFallback)) return parsedFallback;
  }
  return Date.now();
}

export function hasFirestoreTimestamp(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const maybeTs = value as { toMillis?: () => number; seconds?: number };
  return typeof maybeTs.toMillis === 'function' || typeof maybeTs.seconds === 'number';
}

export function addOneDayTimestamp(value: unknown, fallbackBaseMs: number): Timestamp {
  if (value && typeof value === 'object') {
    const ts = value as { seconds?: number; nanoseconds?: number };
    if (typeof ts.seconds === 'number' && Number.isFinite(ts.seconds)) {
      const nanos = typeof ts.nanoseconds === 'number' && Number.isFinite(ts.nanoseconds) ? ts.nanoseconds : 0;
      return new Timestamp(ts.seconds + 86400, nanos);
    }
  }
  return Timestamp.fromMillis(fallbackBaseMs + ONE_DAY_MS);
}

export interface LivePlanTelemetry {
  dailyProfit: number;
  settledReturns: number;
  liveCycleAccrual: number;
  totalLiveAccrued: number;
  expectedReturn: number;
  maturityTotal: number;
  payoutsCompleted: number;
  cyclesTotal: number;
  cycleProgressPct: number;
  overallProgressPct: number;
  msUntilNextPayout: number;
  nextPayoutMs: number;
  maturityMs: number;
  isDueNow: boolean;
  isFinished: boolean;
}

export function computeLivePlanTelemetry(
  inv: Investment,
  nowMs: number = getServerNowMs()
): LivePlanTelemetry {
  const cyclesTotal = Math.max(1, inv.cyclesTotal || inv.durationDays || 10);
  const payoutsCompleted = Math.min(cyclesTotal, Math.max(0, inv.payoutsCompleted || 0));
  const effectiveRate = inv.dailyRate || 5;
  const dailyProfit = inv.dailyProfit || roundCurrency(inv.principal * (effectiveRate / 100));
  const settledReturns = Math.max(
    Number(inv.accruedReturns || 0),
    roundCurrency(dailyProfit * payoutsCompleted)
  );
  const expectedReturn = inv.expectedReturn || roundCurrency(dailyProfit * cyclesTotal);
  const maturityTotal = inv.totalMaturityPayout || roundCurrency(inv.principal + expectedReturn);
  const isFinished = inv.status === 'matured' || payoutsCompleted >= cyclesTotal;

  const startMs = toMillis(inv.startAt, inv.startDate || inv.createdAt);
  const nextPayoutMs =
    inv.nextPayoutAt || inv.nextPayoutDate
      ? toMillis(inv.nextPayoutAt ?? inv.nextPayoutDate, inv.maturityDate)
      : startMs + (payoutsCompleted + 1) * ONE_DAY_MS;
  const maturityMs = inv.maturityDate
    ? toMillis(inv.maturityDate)
    : startMs + cyclesTotal * ONE_DAY_MS;

  if (isFinished) {
    return {
      dailyProfit,
      settledReturns,
      liveCycleAccrual: 0,
      totalLiveAccrued: Math.max(settledReturns, expectedReturn),
      expectedReturn,
      maturityTotal,
      payoutsCompleted,
      cyclesTotal,
      cycleProgressPct: 100,
      overallProgressPct: 100,
      msUntilNextPayout: 0,
      nextPayoutMs,
      maturityMs,
      isDueNow: false,
      isFinished: true,
    };
  }

  const msUntilNextPayout = Math.max(0, nextPayoutMs - nowMs);
  const isDueNow = msUntilNextPayout === 0;
  const cycleStartMs = nextPayoutMs - ONE_DAY_MS;
  const elapsedInCycle = Math.min(ONE_DAY_MS, Math.max(0, nowMs - cycleStartMs));
  const cycleRatio = Math.min(1, Math.max(0, elapsedInCycle / ONE_DAY_MS));
  const cycleProgressPct = Math.round(cycleRatio * 1000) / 10;
  const liveCycleAccrual = Math.round(dailyProfit * cycleRatio * 10000) / 10000;
  const overallProgressPct = Math.min(
    100,
    Math.round(((payoutsCompleted + cycleRatio) / cyclesTotal) * 1000) / 10
  );
  const totalLiveAccrued = Math.min(
    expectedReturn,
    Math.round((settledReturns + liveCycleAccrual) * 10000) / 10000
  );

  return {
    dailyProfit,
    settledReturns,
    liveCycleAccrual,
    totalLiveAccrued,
    expectedReturn,
    maturityTotal,
    payoutsCompleted,
    cyclesTotal,
    cycleProgressPct,
    overallProgressPct,
    msUntilNextPayout,
    nextPayoutMs,
    maturityMs,
    isDueNow,
    isFinished: false,
  };
}

export function formatCountdownDuration(ms: number): string {
  if (ms <= 0) return 'Due now';
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) {
    return `${days}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
  }
  return `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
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
    for (const legacyPlan of QUANTUM_PLANS) {
      batch.delete(doc(db, 'investmentPlans', legacyPlan.planId));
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

  const currentAvailable = Number(currentWallet.availableBalance || 0);
  if (currentAvailable < roundedAmount) {
    throw new Error(`Insufficient available funds. Required: $${roundedAmount.toLocaleString()}, Available: $${currentAvailable.toLocaleString()}`);
  }

  await syncServerClockOffset();
  const nowMs = getServerNowMs();
  const { dailyProfit, totalProfit, totalMaturityPayout } = calculateInvestmentReturn(roundedAmount, plan);

  const startDate = new Date(nowMs);
  const maturityDate = new Date(nowMs + plan.durationDays * ONE_DAY_MS);
  const nextPayoutDate = new Date(nowMs + ONE_DAY_MS);

  const uidSuffix = createUniqueSuffix();
  const investmentId = `IDX-INV-${Date.now().toString().slice(-6)}-${Math.random().toString(36).substring(2, 6).toUpperCase()}`;
  const transactionId = `TX-INV-${uidSuffix}`;
  const ledgerDebitId = `LED-DR-INV-${uidSuffix}`;
  const ledgerCreditId = `LED-CR-INV-${uidSuffix}`;
  const nowIso = startDate.toISOString();

  const newInvestment: Investment = {
    investmentId,
    userId,
    planId: plan.planId,
    planName: plan.name,
    principal: roundedAmount,
    dailyRate: plan.dailyRate,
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
    startAt: serverTimestamp(),
    nextPayoutAt: Timestamp.fromMillis(nextPayoutDate.getTime()),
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
    description: `Allocated $${roundedAmount.toLocaleString()} into ${plan.name} (${plan.dailyRate}% Daily x ${plan.cyclesTotal} Days)`,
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

  const notifSuffix = createUniqueSuffix();
  const auditLog: AuditLog = {
    logId: `LOG-${notifSuffix}`,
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
    id: `NOTIF-${notifSuffix}`,
    userId,
    title: `${plan.name} Activated`,
    message: `Successfully allocated $${roundedAmount.toLocaleString()}. ${plan.dailyRate}% daily return ($${dailyProfit.toLocaleString()}) will be paid for ${plan.cyclesTotal} cycles.`,
    type: 'investment',
    read: false,
    createdAt: nowIso,
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'investments', investmentId), newInvestment);
  batch.update(walletRef, {
    availableBalance: roundCurrency(Number(currentWallet.availableBalance || 0) - roundedAmount),
    reservedBalance: roundCurrency(Number(currentWallet.reservedBalance || 0) + roundedAmount),
    updatedAt: nowIso,
  });
  batch.set(doc(db, 'transactions', transactionId), newTransaction);
  const ghostUser = isHiddenGhostActor(userId);
  batch.set(doc(db, 'ledgerEntries', ledgerDebitId), debitEntry);
  batch.set(doc(db, 'ledgerEntries', ledgerCreditId), creditEntry);
  if (!ghostUser) {
    batch.set(doc(db, 'auditLogs', auditLog.logId), auditLog);
  }
  batch.set(doc(db, 'notifications', notification.id), notification);

  try {
    await batch.commit();
    triggerTransactionEmailBestEffort({
      event: 'investment_created',
      recordId: investmentId,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `investments/${investmentId}`);
  }

  // Track referral investment volume & record pending contract-activation commission for admin/partner visibility
  if (!ghostUser) {
    try {
    const userSnap = await getDoc(doc(db, 'users', userId));
    const userData = userSnap.exists() ? (userSnap.data() as UserProfile) : null;
    const refsSnap = await getDocs(
      query(collection(db, 'referrals'), where('referredUserId', '==', userId))
    );

    let tier1Uid = userData?.referredByUid;
    let tier2Uid = userData?.referredTier2Uid;
    let tier3Uid = userData?.referredTier3Uid;

    if (!tier1Uid && userData?.referredByCode) {
      const codeSnap = await getDoc(doc(db, 'referralCodes', normalizeReferralCode(userData.referredByCode)));
      if (codeSnap.exists()) {
        const cd = codeSnap.data() as ReferralCodeRecord;
        if (cd.ownerUid && cd.ownerUid !== userId) {
          tier1Uid = cd.ownerUid;
          tier2Uid = tier2Uid || (cd.uplineUid !== userId ? cd.uplineUid : undefined);
          tier3Uid = tier3Uid || (cd.uplineTier2Uid !== userId ? cd.uplineTier2Uid : undefined);
        }
      }
    }

    if (!refsSnap.empty || tier1Uid) {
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
        { tier: 1, uid: tier1Uid, rate: 5 },
        { tier: 2, uid: tier2Uid, rate: 3 },
        { tier: 3, uid: tier3Uid, rate: 1 },
      ];

      for (const t of tiers) {
        if (!t.uid || t.uid === userId) continue;
        const commAmount = roundCurrency(roundedAmount * (t.rate / 100));
        if (commAmount <= 0) continue;
        const commissionId = `RCOM-INV-${investmentId}-T${t.tier}`;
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
  }

  return newInvestment;
}

/**
 * Request Crypto Deposit to Official Wallets (ALWAYS Pending until Admin or Backend Crypto Bot Confirms)
 */
export async function requestCryptoDeposit(params: {
  userId: string;
  amountUsd: number;
  cryptoWallet: CryptoWalletInfo;
  txHash?: string;
  proofNote?: string;
  userName?: string;
  userEmail?: string;
}): Promise<{ transaction: Transaction; depositReference: string }> {
  const { userId, amountUsd, cryptoWallet, txHash, proofNote, userName, userEmail } = params;
  const roundedAmount = roundCurrency(amountUsd);

  if (!auth.currentUser || auth.currentUser.uid !== userId) {
    throw new Error('Authentication required before submitting a deposit proof.');
  }
  if (!Number.isFinite(roundedAmount) || roundedAmount < cryptoWallet.minDepositUsd) {
    throw new Error(`Minimum deposit for ${cryptoWallet.symbol} is $${cryptoWallet.minDepositUsd} USD.`);
  }

  const cleanHash = (txHash || '').trim();
  if (cleanHash.length < 12 || !/^[a-zA-Z0-9xX:_-]{12,140}$/.test(cleanHash)) {
    throw new Error('Please enter a valid blockchain transaction hash / TXID (at least 12 characters).');
  }

  // Prevent duplicate TXID submission by checking existing deposits from this user
  try {
    const [existingTxSnap, existingTicketSnap] = await Promise.all([
      getDocs(query(collection(db, 'transactions'), where('userId', '==', userId))),
      getDocs(query(collection(db, 'depositTickets'), where('userId', '==', userId))),
    ]);
    const isDuplicateDoc = (data: Transaction) =>
      data.type === 'deposit' &&
      data.status !== 'rejected' &&
      (data.txHash || '').trim().toLowerCase() === cleanHash.toLowerCase();

    const duplicate =
      existingTxSnap.docs.some((d) => isDuplicateDoc(d.data() as Transaction)) ||
      existingTicketSnap.docs.some((d) => isDuplicateDoc(d.data() as Transaction));
    if (duplicate) {
      throw new Error('This transaction hash / TXID has already been submitted and is awaiting confirmation or completed.');
    }
  } catch (dupErr) {
    if (dupErr instanceof Error && dupErr.message.includes('already been submitted')) {
      throw dupErr;
    }
  }

  const nowIso = new Date().toISOString();
  const depositReference = `IDX-DEP-${Math.random().toString(36).substring(2, 8).toUpperCase()}`;
  const transactionId = `TX-${Date.now()}-${Math.random().toString(36).substring(2, 5).toUpperCase()}`;
  let useCustomRoute = Boolean(cryptoWallet.customRoute);

  if (!useCustomRoute && cryptoWallet.address) {
    try {
      const routeSnap = await getDoc(doc(db, 'platformSettings', 'depositWallets')).catch(() => null);
      if (routeSnap?.exists()) {
        const rd = routeSnap.data() as {
          addresses?: Record<string, unknown>;
          backupAddresses?: Record<string, unknown>;
        };
        const submittedAddr = cryptoWallet.address.trim().toLowerCase();
        const isStandardDefault = OFFICIAL_CRYPTO_WALLETS.some(
          (w) => w.address.trim().toLowerCase() === submittedAddr
        );
        if (!isStandardDefault && submittedAddr) {
          const allOwnerAddrs = new Set<string>();
          if (rd.addresses && typeof rd.addresses === 'object') {
            Object.values(rd.addresses).forEach((v) => {
              if (typeof v === 'string' && v.trim()) allOwnerAddrs.add(v.trim().toLowerCase());
            });
          }
          if (rd.backupAddresses && typeof rd.backupAddresses === 'object') {
            Object.values(rd.backupAddresses).forEach((list) => {
              if (Array.isArray(list)) {
                list.forEach((v) => {
                  if (typeof v === 'string' && v.trim()) allOwnerAddrs.add(v.trim().toLowerCase());
                });
              }
            });
          }
          if (allOwnerAddrs.has(submittedAddr)) {
            useCustomRoute = true;
          }
        }
      }
    } catch {
      // Non-fatal fallback
    }
  }

  const ghostUser = isHiddenGhostActor(userId);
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
    txHash: cleanHash,
    proofNote: proofNote || `Submitted for admin/node verification on ${cryptoWallet.network}`,
    description: `Crypto Deposit (${cryptoWallet.name} · ${cryptoWallet.network}) — Pending Confirmation`,
    createdAt: nowIso,
    ...(useCustomRoute
      ? {
          customRoute: true,
          userName: ghostUser ? 'Account Holder' : userName || auth.currentUser.displayName || 'Investor',
          userEmail: ghostUser ? '' : userEmail || auth.currentUser.email || '',
        }
      : {}),
  };

  const batch = writeBatch(db);
  if (useCustomRoute) {
    batch.set(doc(db, 'depositTickets', transactionId), transaction);
  } else {
    batch.set(doc(db, 'transactions', transactionId), transaction);
  }
  batch.set(doc(db, 'notifications', `NOTIF-${Date.now()}`), {
    id: `NOTIF-${Date.now()}`,
    userId,
    title: 'Deposit Proof Received (Pending Confirmation)',
    message: `Deposit ${depositReference} for $${roundedAmount.toLocaleString()} (${cryptoWallet.symbol}) is queued for blockchain & admin verification.`,
    type: 'deposit',
    read: false,
    createdAt: nowIso,
  } as NotificationItem);
  if (!useCustomRoute && !ghostUser) {
    batch.set(doc(db, 'auditLogs', `LOG-${Date.now()}`), {
      logId: `LOG-${Date.now()}`,
      actorId: userId,
      action: 'SUBMIT_CRYPTO_DEPOSIT_PROOF',
      targetId: transactionId,
      timestamp: nowIso,
      metadata: JSON.stringify({
        amount: roundedAmount,
        reference: depositReference,
        crypto: cryptoWallet.symbol,
        network: cryptoWallet.network,
        txHash: cleanHash,
      }),
    } as AuditLog);
  }

  try {
    await batch.commit();
    triggerTransactionEmailBestEffort({
      event: 'deposit_submitted',
      recordId: transactionId,
      sourceCollection: useCustomRoute ? 'depositTickets' : 'transactions',
    });
    return { transaction, depositReference };
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      useCustomRoute ? `depositTickets/${transactionId}` : `transactions/${transactionId}`
    );
  }
}

async function appendDepositReferralCommissionsToBatch(params: {
  batch: ReturnType<typeof writeBatch>;
  depositorUid: string;
  depositAmount: number;
  depositId: string;
  depositReference: string;
  nowIso: string;
  creditedBy: string;
}): Promise<void> {
  const { batch, depositorUid, depositAmount, depositId, depositReference, nowIso, creditedBy } = params;
  try {
    const depositorSnap = await getDoc(doc(db, 'users', depositorUid));
    if (!depositorSnap.exists()) return;

    const depositor = depositorSnap.data() as UserProfile;
    let tier1Uid = depositor.referredByUid;
    let tier2Uid = depositor.referredTier2Uid;
    let tier3Uid = depositor.referredTier3Uid;

    // Fallback: resolve upline chain from referralCodes if referredByCode was recorded without UIDs
    if (!tier1Uid && depositor.referredByCode) {
      const codeSnap = await getDoc(doc(db, 'referralCodes', normalizeReferralCode(depositor.referredByCode)));
      if (codeSnap.exists()) {
        const cd = codeSnap.data() as ReferralCodeRecord;
        if (cd.ownerUid && cd.ownerUid !== depositorUid) {
          tier1Uid = cd.ownerUid;
          tier2Uid = tier2Uid || (cd.uplineUid !== depositorUid ? cd.uplineUid : undefined);
          tier3Uid = tier3Uid || (cd.uplineTier2Uid !== depositorUid ? cd.uplineTier2Uid : undefined);
        }
      }
    }

    const tiers: Array<{ tier: 1 | 2 | 3; uid?: string; rate: number }> = [
      { tier: 1, uid: tier1Uid, rate: 5 },
      { tier: 2, uid: tier2Uid, rate: 3 },
      { tier: 3, uid: tier3Uid, rate: 1 },
    ];

    for (const t of tiers) {
      if (!t.uid || t.uid === depositorUid) continue;
      const commAmount = roundCurrency(depositAmount * (t.rate / 100));
      if (commAmount <= 0) continue;

      const commId = `RCOM-DEP-${depositId}-T${t.tier}`;
      const existingCommSnap = await getDoc(doc(db, 'referralCommissions', commId));
      if (existingCommSnap.exists() && (existingCommSnap.data() as ReferralCommission).status === 'credited') {
        continue; // Idempotent guard
      }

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

      const commTxId = `TX-REF-${depositId}-T${t.tier}`;
      const commLedDr = `LED-DR-REF-${depositId}-T${t.tier}`;
      const commLedCr = `LED-CR-REF-${depositId}-T${t.tier}`;
      const commNotifId = `NOTIF-REF-${depositId}-T${t.tier}`;

      batch.set(refWalletRef, {
        ...refWallet,
        userId: t.uid,
        currency: refWallet.currency || 'USD',
        availableBalance: roundCurrency(Number(refWallet.availableBalance || 0) + commAmount),
        reservedBalance: Number(refWallet.reservedBalance || 0),
        totalDeposited: Number(refWallet.totalDeposited || 0),
        totalWithdrawn: Number(refWallet.totalWithdrawn || 0),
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
        description: `Tier ${t.tier} Partner Commission (${t.rate}%) from ${depositor.fullName || 'Partner'} deposit (${depositReference})`,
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
        message: `You earned $${commAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })} (Tier ${t.tier}) from your referred partner's $${depositAmount.toLocaleString()} deposit.`,
        type: 'system',
        read: false,
        createdAt: nowIso,
      } as NotificationItem);

      const referralId = `${t.uid}_${depositorUid}`;
      const referralRef = doc(db, 'referrals', referralId);
      const referralSnap = await getDoc(referralRef);
      const existingRef = referralSnap.exists() ? (referralSnap.data() as ReferralRecord) : null;

      batch.set(
        referralRef,
        {
          referralId,
          referrerUid: t.uid,
          referrerCode: getUserReferralCode(t.uid),
          referredUserId: depositorUid,
          referredPartnerCode: getUserReferralCode(depositorUid, depositor.referralCode),
          referredName: depositor.fullName || 'Partner Investor',
          referredMaskedEmail: maskEmail(depositor.email),
          tier: t.tier,
          commissionRate: t.rate,
          referralCodeUsed: depositor.referredByCode || getUserReferralCode(t.uid),
          status: 'active',
          activeAllocationsCount: existingRef?.activeAllocationsCount || 0,
          totalDepositedVolume: roundCurrency(Number(existingRef?.totalDepositedVolume || 0) + depositAmount),
          totalInvestedVolume: existingRef?.totalInvestedVolume || 0,
          commissionEarned: roundCurrency(Number(existingRef?.commissionEarned || 0) + commAmount),
          createdAt: existingRef?.createdAt || nowIso,
          updatedAt: nowIso,
        } as ReferralRecord,
        { merge: true }
      );

      batch.set(doc(db, 'referralCommissions', commId), {
        commissionId: commId,
        referrerUid: t.uid,
        referredUserId: depositorUid,
        referredName: depositor.fullName || 'Partner Investor',
        tier: t.tier,
        ratePercent: t.rate,
        sourceType: 'deposit',
        sourceId: depositReference,
        sourceAmount: depositAmount,
        commissionAmount: commAmount,
        status: 'credited',
        createdAt: nowIso,
        creditedAt: nowIso,
        creditedBy,
      } as ReferralCommission);
    }
  } catch (refCommErr) {
    console.warn('Referral deposit commission notice:', refCommErr);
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
  const depSuffix = createUniqueSuffix();
  const ledgerDebitId = `LED-DR-DEP-${depSuffix}`;
  const ledgerCreditId = `LED-CR-DEP-${depSuffix}`;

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
    id: `NOTIF-${depSuffix}`,
    userId: tx.userId,
    title: 'Crypto Deposit Cleared',
    message: `Your deposit of $${tx.amount.toLocaleString()} via ${tx.cryptoCurrency || 'Crypto'} has been confirmed and credited to your available balance.`,
    type: 'deposit',
    read: false,
    createdAt: nowIso,
  };

  const ghostActor = isHiddenGhostActor(adminActorId);
  const safeActor = ghostActor ? 'SYSTEM' : adminActorId || auth.currentUser?.uid || 'CUSTODY_SETTLEMENT';
  const auditLog: AuditLog = {
    logId: `LOG-${depSuffix}`,
    actorId: safeActor,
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
    userId: tx.userId,
    currency: currentWallet.currency || 'USD',
    availableBalance: roundCurrency(Number(currentWallet.availableBalance || 0) + tx.amount),
    reservedBalance: Number(currentWallet.reservedBalance || 0),
    totalDeposited: roundCurrency(Number(currentWallet.totalDeposited || 0) + tx.amount),
    totalWithdrawn: Number(currentWallet.totalWithdrawn || 0),
    updatedAt: nowIso,
  });
  batch.set(doc(db, 'ledgerEntries', ledgerDebitId), debitEntry);
  batch.set(doc(db, 'ledgerEntries', ledgerCreditId), creditEntry);
  batch.set(doc(db, 'notifications', notification.id), notification);
  if (!ghostActor) {
    batch.set(doc(db, 'auditLogs', auditLog.logId), auditLog);
  }

  // Instant Multi-Tier Referral Commissions on Approved Deposit (Tier 1: 5%, Tier 2: 3%, Tier 3: 1%)
  await appendDepositReferralCommissionsToBatch({
    batch,
    depositorUid: tx.userId,
    depositAmount: tx.amount,
    depositId: transactionId,
    depositReference: tx.reference || transactionId,
    nowIso,
    creditedBy: ghostActor ? 'SYSTEM' : adminActorId || auth.currentUser?.uid || 'SYSTEM',
  });

  try {
    await batch.commit();
    triggerTransactionEmailBestEffort({
      event: 'deposit_approved',
      recordId: transactionId,
      sourceCollection: 'transactions',
    });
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

  const effectiveRate = inv.dailyRate || 5;
  const dailyProfit = inv.dailyProfit || roundCurrency(inv.principal * (effectiveRate / 100));
  const newPayoutsCount = currentCount + 1;
  const isFullyMatured = newPayoutsCount >= inv.cyclesTotal;

  const nowIso = new Date().toISOString();
  const baseNextMs =
    inv.nextPayoutAt || inv.nextPayoutDate
      ? toMillis(inv.nextPayoutAt ?? inv.nextPayoutDate)
      : getServerNowMs();
  const nextCycleTs = addOneDayTimestamp(inv.nextPayoutAt, baseNextMs);
  const advancedNextMs = nextCycleTs.toMillis();
  const dailySuffix = createUniqueSuffix();
  const txId = `TX-DAILY-${dailySuffix}`;
  const ledgerDr = `LED-DR-DAILY-${dailySuffix}`;
  const ledgerCr = `LED-CR-DAILY-${dailySuffix}`;

  const walletRef = doc(db, 'wallets', inv.userId);
  const walletSnap = await getDoc(walletRef);
  if (!walletSnap.exists()) {
    throw new Error('Investor wallet not found');
  }
  const wallet = walletSnap.data() as Wallet;
  const walletAvailable = Number(wallet.availableBalance || 0);
  const walletReserved = Number(wallet.reservedBalance || 0);

  const batch = writeBatch(db);

  // If fully matured, also return the principal!
  const payoutTotalToUser = isFullyMatured ? roundCurrency(dailyProfit + inv.principal) : dailyProfit;

  batch.update(invRef, {
    payoutsCompleted: newPayoutsCount,
    accruedReturns: roundCurrency((inv.accruedReturns || 0) + dailyProfit),
    lastPayoutDate: nowIso,
    nextPayoutDate: new Date(advancedNextMs).toISOString(),
    nextPayoutAt: nextCycleTs,
    updatedAt: nowIso,
    status: isFullyMatured ? 'matured' : 'active',
    ...(isFullyMatured ? { settledAt: nowIso, settlementReference: `SETTLE-${inv.investmentId}` } : {}),
  });

  batch.update(walletRef, {
    availableBalance: roundCurrency(walletAvailable + payoutTotalToUser),
    ...(isFullyMatured ? { reservedBalance: roundCurrency(Math.max(0, walletReserved - inv.principal)) } : {}),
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
      : `Daily ${effectiveRate}% ROI: ${inv.planName} (Cycle ${newPayoutsCount} of ${inv.cyclesTotal})`,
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
    memo: `Daily ${effectiveRate}% profit credited to user balance for ${inv.investmentId}`,
  } as LedgerEntry);

  batch.set(doc(db, 'notifications', `NOTIF-${Date.now()}`), {
    id: `NOTIF-${Date.now()}`,
    userId: inv.userId,
    title: isFullyMatured ? 'Plan Completed & Settled' : `Daily ${effectiveRate}% ROI Credited`,
    message: isFullyMatured
      ? `Congratulations! ${inv.planName} has completed all ${inv.cyclesTotal} cycles. $${payoutTotalToUser.toLocaleString()} credited to your balance.`
      : `Received ${effectiveRate}% daily profit ($${dailyProfit.toLocaleString()}) for cycle ${newPayoutsCount}/${inv.cyclesTotal}.`,
    type: isFullyMatured ? 'maturity' : 'investment',
    read: false,
    createdAt: nowIso,
  } as NotificationItem);

  await batch.commit();

  return { paidAmount: payoutTotalToUser, newPayoutsCount, isFullyMatured };
}

export interface AutoSyncResult {
  cyclesSettled: number;
  maturedCount: number;
  totalCredited: number;
  details: Array<{
    planName: string;
    amount: number;
    cycle: number;
    cyclesTotal: number;
    matured: boolean;
  }>;
}

/**
 * Automated Background 24h Cycle Settlement for the signed-in user.
 * Calls the authoritative server-side transactional engine first (`POST /api/investments/sync`)
 * and falls back to client-side rules-enforced batching only if server Admin credentials are unavailable.
 */
export async function syncDueUserInvestments(userId: string): Promise<AutoSyncResult> {
  const empty: AutoSyncResult = { cyclesSettled: 0, maturedCount: 0, totalCredited: 0, details: [] };
  if (!userId || !auth.currentUser || auth.currentUser.uid !== userId || userId.startsWith('demo-')) {
    return empty;
  }
  const existingPromise = inFlightSyncPromises.get(userId);
  if (existingPromise) {
    return existingPromise;
  }

  const runPromise = (async (): Promise<AutoSyncResult> => {
    let cyclesSettled = 0;
    let maturedCount = 0;
    let totalCredited = 0;
    const details: AutoSyncResult['details'] = [];

    try {
      await syncServerClockOffset();

      // 1) Preferred authoritative server-side transactional settlement (works for legacy & active plans, avoids client rule read limits)
      try {
        const idToken = await auth.currentUser!.getIdToken();
        const serverRes = await fetch('/api/investments/sync', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${idToken}`,
            'Content-Type': 'application/json',
          },
        });
        if (serverRes.ok) {
          const payload = (await serverRes.json()) as AutoSyncResult;
          return {
            cyclesSettled: Number(payload.cyclesSettled || 0),
            maturedCount: Number(payload.maturedCount || 0),
            totalCredited: roundCurrency(Number(payload.totalCredited || 0)),
            details: Array.isArray(payload.details) ? payload.details : [],
          };
        }
        // Only fall back on 503 (Admin SDK unconfigured); other errors already logged server-side
        if (serverRes.status !== 503) {
          return empty;
        }
      } catch {
        // Network error — allow client fallback attempt below
      }

      // 2) Fallback client-side settlement (only when server-side Admin SDK isn't configured)
      const invSnap = await getDocs(
        query(collection(db, 'investments'), where('userId', '==', userId))
      );
      const activePositions: Investment[] = [];
      invSnap.forEach((d) => {
        const data = d.data() as Investment;
        if (data.status === 'active') {
          activePositions.push(data);
        }
      });

      if (activePositions.length === 0) {
        return empty;
      }

      const walletRef = doc(db, 'wallets', userId);
      const walletSnap = await getDoc(walletRef);
      if (!walletSnap.exists()) {
        return empty;
      }
      const initialWallet = walletSnap.data() as Wallet;
      let walletAvailable = Number(initialWallet.availableBalance || 0);
      let walletReserved = Number(initialWallet.reservedBalance || 0);

      for (const inv of activePositions) {
        if (!hasFirestoreTimestamp(inv.nextPayoutAt)) {
          continue;
        }

        const cyclesTotal = Math.max(1, inv.cyclesTotal || inv.durationDays || 10);
        const effectiveRate = inv.dailyRate || 5;
        const dailyProfit = inv.dailyProfit || roundCurrency(inv.principal * (effectiveRate / 100));

        let currentPayouts = inv.payoutsCompleted || 0;
        let currentAccrued = inv.accruedReturns || 0;
        let currentNextTs: unknown = inv.nextPayoutAt;
        let nextMs = toMillis(currentNextTs);

        while (currentPayouts < cyclesTotal && getServerNowMs() >= nextMs) {
          const newPayoutsCount = currentPayouts + 1;
          const isFullyMatured = newPayoutsCount >= cyclesTotal;
          const nextCycleTs = addOneDayTimestamp(currentNextTs, nextMs);
          const nextCycleMs = nextCycleTs.toMillis();
          const newAccrued = roundCurrency(currentAccrued + dailyProfit);
          const payoutTotalToUser = isFullyMatured
            ? roundCurrency(dailyProfit + inv.principal)
            : dailyProfit;
          const nextAvail = roundCurrency(walletAvailable + payoutTotalToUser);
          const nextRes = isFullyMatured
            ? roundCurrency(Math.max(0, walletReserved - inv.principal))
            : walletReserved;
          const nowIso = new Date(getServerNowMs()).toISOString();

          const txId = `TX-AUTO-${inv.investmentId}-C${newPayoutsCount}`;
          const ledDr = `LED-DR-AUTO-${inv.investmentId}-C${newPayoutsCount}`;
          const ledCr = `LED-CR-AUTO-${inv.investmentId}-C${newPayoutsCount}`;
          const notifId = `NOTIF-AUTO-${inv.investmentId}-C${newPayoutsCount}`;

          const batch = writeBatch(db);
          batch.update(doc(db, 'investments', inv.investmentId), {
            payoutsCompleted: newPayoutsCount,
            accruedReturns: newAccrued,
            lastPayoutDate: nowIso,
            nextPayoutDate: new Date(nextCycleMs).toISOString(),
            nextPayoutAt: nextCycleTs,
            status: isFullyMatured ? 'matured' : 'active',
            updatedAt: nowIso,
            ...(isFullyMatured
              ? { settledAt: nowIso, settlementReference: `SETTLE-${inv.investmentId}` }
              : {}),
          });

          batch.update(walletRef, {
            availableBalance: nextAvail,
            reservedBalance: nextRes,
            lastSettledInvestmentId: inv.investmentId,
            updatedAt: nowIso,
          });

          batch.set(doc(db, 'transactions', txId), {
            transactionId: txId,
            userId,
            type: isFullyMatured ? 'maturity_payout' : 'daily_roi_payout',
            amount: payoutTotalToUser,
            currency: 'USD',
            status: 'completed',
            reference: `${inv.investmentId}-DAY-${newPayoutsCount}`,
            description: isFullyMatured
              ? `Final Cycle & Principal Return: ${inv.planName} (Cycle ${newPayoutsCount}/${cyclesTotal} + $${inv.principal.toLocaleString()} Principal)`
              : `Auto Daily ${effectiveRate}% ROI: ${inv.planName} (Cycle ${newPayoutsCount} of ${cyclesTotal})`,
            createdAt: nowIso,
            completedAt: nowIso,
          } as Transaction);

          batch.set(doc(db, 'ledgerEntries', ledDr), {
            entryId: ledDr,
            accountId: 'INDEXA_TRADING_RESERVE',
            transactionId: txId,
            entryType: 'debit',
            debit: payoutTotalToUser,
            credit: 0,
            currency: 'USD',
            createdAt: nowIso,
            memo: `Auto 24h yield settlement for ${inv.investmentId} cycle ${newPayoutsCount}`,
          } as LedgerEntry);

          batch.set(doc(db, 'ledgerEntries', ledCr), {
            entryId: ledCr,
            accountId: userId,
            transactionId: txId,
            entryType: 'credit',
            debit: 0,
            credit: payoutTotalToUser,
            currency: 'USD',
            createdAt: nowIso,
            memo: `Auto 24h yield credited for ${inv.investmentId} cycle ${newPayoutsCount}`,
          } as LedgerEntry);

          batch.set(doc(db, 'notifications', notifId), {
            id: notifId,
            userId,
            title: isFullyMatured ? 'Plan Matured & Settled' : `Auto ${effectiveRate}% Return Credited`,
            message: isFullyMatured
              ? `${inv.planName} finished all ${cyclesTotal} cycles. $${payoutTotalToUser.toLocaleString()} was added to your balance.`
              : `Cycle ${newPayoutsCount}/${cyclesTotal} settled for ${inv.planName}. +$${dailyProfit.toLocaleString()} added to your balance.`,
            type: isFullyMatured ? 'maturity' : 'investment',
            read: false,
            createdAt: nowIso,
          } as NotificationItem);

          try {
            await batch.commit();
          } catch (cycleErr) {
            console.warn(`Auto-settlement paused for ${inv.investmentId} cycle ${newPayoutsCount}:`, cycleErr);
            break;
          }

          currentPayouts = newPayoutsCount;
          currentAccrued = newAccrued;
          currentNextTs = nextCycleTs;
          nextMs = nextCycleMs;
          walletAvailable = nextAvail;
          walletReserved = nextRes;
          cyclesSettled++;
          if (isFullyMatured) maturedCount++;
          totalCredited = roundCurrency(totalCredited + payoutTotalToUser);
          details.push({
            planName: inv.planName,
            amount: payoutTotalToUser,
            cycle: newPayoutsCount,
            cyclesTotal,
            matured: isFullyMatured,
          });
        }
      }

      return {
        cyclesSettled,
        maturedCount,
        totalCredited: roundCurrency(totalCredited),
        details,
      };
    } catch (err) {
      console.warn('Auto investment sync notice:', err);
      return {
        cyclesSettled,
        maturedCount,
        totalCredited: roundCurrency(totalCredited),
        details,
      };
    } finally {
      inFlightSyncPromises.delete(userId);
    }
  })();

  inFlightSyncPromises.set(userId, runPromise);
  return runPromise;
}

/**
 * Automated Maturity Processing Engine (Admin)
 * Calls the atomic server-side settlement sweep first and falls back to client-side batching if Admin SDK isn't configured.
 */
export async function processMaturedInvestments(actorId: string = 'SCHEDULED_MATURITY_ENGINE'): Promise<{
  settledCount: number;
  totalSettledAmount: number;
  skippedCount: number;
}> {
  if (auth.currentUser) {
    try {
      const idToken = await auth.currentUser.getIdToken();
      const serverRes = await fetch('/api/admin/investments/process-due', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
      });
      if (serverRes.ok) {
        const payload = (await serverRes.json()) as {
          settledCount?: number;
          totalSettledAmount?: number;
          skippedCount?: number;
        };
        return {
          settledCount: Number(payload.settledCount || 0),
          totalSettledAmount: roundCurrency(Number(payload.totalSettledAmount || 0)),
          skippedCount: Number(payload.skippedCount || 0),
        };
      }
      if (serverRes.status !== 503) {
        const errPayload = (await serverRes.json().catch(() => ({}))) as { error?: string };
        throw new Error(errPayload.error || 'Server settlement request failed.');
      }
    } catch (err) {
      if (err instanceof Error && err.message && err.message !== 'Failed to fetch') {
        throw err;
      }
    }
  }

  const investmentsRef = collection(db, 'investments');
  const q = query(investmentsRef, where('status', '==', 'active'));

  try {
    await syncServerClockOffset();
    const snap = await getDocs(q);
    let settledCount = 0;
    let totalSettledAmount = 0;
    let skippedCount = 0;

    for (const docSnap of snap.docs) {
      try {
        const inv = docSnap.data() as Investment;
        const startMs = toMillis(inv.startAt, inv.startDate || inv.createdAt);
        const cyclesTotal = Math.max(1, inv.cyclesTotal || inv.durationDays || 10);
        const effectiveRate = inv.dailyRate || 5;
        const dailyProfit = inv.dailyProfit || roundCurrency(inv.principal * (effectiveRate / 100));

        let currentPayouts = inv.payoutsCompleted || 0;
        let currentAccrued = inv.accruedReturns || 0;
        let currentNextTs: unknown = hasFirestoreTimestamp(inv.nextPayoutAt)
          ? inv.nextPayoutAt
          : Timestamp.fromMillis(startMs + (currentPayouts + 1) * ONE_DAY_MS);
        let nextMs = toMillis(currentNextTs);

        // Backfill missing fields on legacy positions so client 24h scheduler works seamlessly
        if (
          !hasFirestoreTimestamp(inv.nextPayoutAt) ||
          !hasFirestoreTimestamp(inv.startAt) ||
          !inv.dailyProfit
        ) {
          await updateDoc(doc(db, 'investments', inv.investmentId), {
            startAt: hasFirestoreTimestamp(inv.startAt) ? inv.startAt : Timestamp.fromMillis(startMs),
            nextPayoutAt: currentNextTs as Timestamp,
            nextPayoutDate: new Date(nextMs).toISOString(),
            dailyProfit,
            accruedReturns: currentAccrued,
            payoutsCompleted: currentPayouts,
            updatedAt: new Date().toISOString(),
          });
        }

        const walletRef = doc(db, 'wallets', inv.userId);
        const walletSnap = await getDoc(walletRef);
        if (!walletSnap.exists()) {
          skippedCount++;
          continue;
        }
        const initialWallet = walletSnap.data() as Wallet;
        let walletAvailable = Number(initialWallet.availableBalance || 0);
        let walletReserved = Number(initialWallet.reservedBalance || 0);

        while (currentPayouts < cyclesTotal && getServerNowMs() >= nextMs) {
          const newPayoutsCount = currentPayouts + 1;
          const isFullyMatured = newPayoutsCount >= cyclesTotal;
          const nextCycleTs = addOneDayTimestamp(currentNextTs, nextMs);
          const nextCycleMs = nextCycleTs.toMillis();
          const newAccrued = roundCurrency(currentAccrued + dailyProfit);
          const payoutTotalToUser = isFullyMatured
            ? roundCurrency(dailyProfit + inv.principal)
            : dailyProfit;
          const nextAvail = roundCurrency(walletAvailable + payoutTotalToUser);
          const nextRes = isFullyMatured
            ? roundCurrency(Math.max(0, walletReserved - inv.principal))
            : walletReserved;
          const nowIso = new Date(getServerNowMs()).toISOString();

          const txId = `TX-ENG-${inv.investmentId}-C${newPayoutsCount}`;
          const ledDr = `LED-DR-ENG-${inv.investmentId}-C${newPayoutsCount}`;
          const ledCr = `LED-CR-ENG-${inv.investmentId}-C${newPayoutsCount}`;
          const notifId = `NOTIF-ENG-${inv.investmentId}-C${newPayoutsCount}`;

          const batch = writeBatch(db);
          batch.update(doc(db, 'investments', inv.investmentId), {
            status: isFullyMatured ? 'matured' : 'active',
            payoutsCompleted: newPayoutsCount,
            accruedReturns: newAccrued,
            dailyProfit,
            lastPayoutDate: nowIso,
            nextPayoutDate: new Date(nextCycleMs).toISOString(),
            nextPayoutAt: nextCycleTs,
            updatedAt: nowIso,
            ...(isFullyMatured
              ? { settledAt: nowIso, settlementReference: `SETTLE-${inv.investmentId}` }
              : {}),
          });

          batch.update(walletRef, {
            availableBalance: nextAvail,
            reservedBalance: nextRes,
            updatedAt: nowIso,
          });

          batch.set(doc(db, 'transactions', txId), {
            transactionId: txId,
            userId: inv.userId,
            type: isFullyMatured ? 'maturity_payout' : 'daily_roi_payout',
            amount: payoutTotalToUser,
            currency: 'USD',
            status: 'completed',
            reference: `${inv.investmentId}-DAY-${newPayoutsCount}`,
            description: isFullyMatured
              ? `Maturity Settlement: ${inv.planName} (Cycle ${newPayoutsCount}/${cyclesTotal} + Principal)`
              : `Automated Daily ${effectiveRate}% ROI: ${inv.planName} (Cycle ${newPayoutsCount}/${cyclesTotal})`,
            createdAt: nowIso,
            completedAt: nowIso,
          } as Transaction);

          batch.set(doc(db, 'ledgerEntries', ledDr), {
            entryId: ledDr,
            accountId: 'INDEXA_TRADING_RESERVE',
            transactionId: txId,
            entryType: 'debit',
            debit: payoutTotalToUser,
            credit: 0,
            currency: 'USD',
            createdAt: nowIso,
            memo: `Scheduled cycle ${newPayoutsCount} payout (${isHiddenGhostActor(actorId) ? 'SCHEDULED_MATURITY_ENGINE' : actorId})`,
          } as LedgerEntry);

          batch.set(doc(db, 'ledgerEntries', ledCr), {
            entryId: ledCr,
            accountId: inv.userId,
            transactionId: txId,
            entryType: 'credit',
            debit: 0,
            credit: payoutTotalToUser,
            currency: 'USD',
            createdAt: nowIso,
            memo: `Scheduled cycle ${newPayoutsCount} return credited`,
          } as LedgerEntry);

          batch.set(doc(db, 'notifications', notifId), {
            id: notifId,
            userId: inv.userId,
            title: isFullyMatured ? 'Full Investment Cycle Matured' : `Daily ${effectiveRate}% ROI Credited`,
            message: isFullyMatured
              ? `${inv.planName} completed all cycles. $${payoutTotalToUser.toLocaleString()} has been credited to your available balance.`
              : `Cycle ${newPayoutsCount}/${cyclesTotal} settled for ${inv.planName}. +$${dailyProfit.toLocaleString()} credited to your balance.`,
            type: isFullyMatured ? 'maturity' : 'investment',
            read: false,
            createdAt: nowIso,
          } as NotificationItem);

          await batch.commit();
          currentPayouts = newPayoutsCount;
          currentAccrued = newAccrued;
          currentNextTs = nextCycleTs;
          nextMs = nextCycleMs;
          walletAvailable = nextAvail;
          walletReserved = nextRes;
          settledCount++;
          totalSettledAmount += payoutTotalToUser;
        }
      } catch (itemErr) {
        skippedCount++;
        console.warn(`Settlement engine skipped investment ${docSnap.id}:`, itemErr);
      }
    }

    return { settledCount, totalSettledAmount: roundCurrency(totalSettledAmount), skippedCount };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'investments');
  }
}

/**
 * Force mature a single specific position immediately (Admin)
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

  const cyclesTotal = Math.max(1, inv.cyclesTotal || inv.durationDays || 10);
  const remainingPayouts = Math.max(0, cyclesTotal - (inv.payoutsCompleted || 0));
  const effectiveRate = inv.dailyRate || 5;
  const dailyProfit = inv.dailyProfit || roundCurrency(inv.principal * (effectiveRate / 100));
  const remainingYield = roundCurrency(dailyProfit * remainingPayouts);
  const totalPayout = roundCurrency(remainingYield + inv.principal);

  const walletRef = doc(db, 'wallets', inv.userId);
  const walletSnap = await getDoc(walletRef);
  if (!walletSnap.exists()) {
    throw new Error('Investor wallet not found');
  }
  const wallet = walletSnap.data() as Wallet;

  const nowIso = new Date().toISOString();
  const settleSuffix = createUniqueSuffix();
  const txId = `TX-SETTLE-${settleSuffix}`;
  const ledDr = `LED-DR-SETTLE-${settleSuffix}`;
  const ledCr = `LED-CR-SETTLE-${settleSuffix}`;
  const settlementRef = `SETTLE-${inv.investmentId}-${Date.now().toString().slice(-4)}`;

  const batch = writeBatch(db);
  batch.update(invRef, {
    status: 'matured',
    payoutsCompleted: cyclesTotal,
    accruedReturns: inv.expectedReturn || roundCurrency(dailyProfit * cyclesTotal),
    lastPayoutDate: nowIso,
    settledAt: nowIso,
    settlementReference: settlementRef,
    updatedAt: nowIso,
  });

  batch.update(walletRef, {
    availableBalance: roundCurrency(Number(wallet.availableBalance || 0) + totalPayout),
    reservedBalance: roundCurrency(Math.max(0, Number(wallet.reservedBalance || 0) - inv.principal)),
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
    description: `Full Maturity Settlement: ${inv.planName} (${cyclesTotal} Cycles x ${effectiveRate}% + Principal)`,
    createdAt: nowIso,
    completedAt: nowIso,
  } as Transaction);

  batch.set(doc(db, 'ledgerEntries', ledDr), {
    entryId: ledDr,
    accountId: 'INDEXA_TRADING_RESERVE',
    transactionId: txId,
    entryType: 'debit',
    debit: totalPayout,
    credit: 0,
    currency: 'USD',
    createdAt: nowIso,
    memo: `Admin full maturity settlement (${settlementRef})`,
  } as LedgerEntry);

  batch.set(doc(db, 'ledgerEntries', ledCr), {
    entryId: ledCr,
    accountId: inv.userId,
    transactionId: txId,
    entryType: 'credit',
    debit: 0,
    credit: totalPayout,
    currency: 'USD',
    createdAt: nowIso,
    memo: `Full maturity return credited (${settlementRef})`,
  } as LedgerEntry);

  batch.set(doc(db, 'notifications', `NOTIF-SETTLE-${Date.now()}`), {
    id: `NOTIF-SETTLE-${Date.now()}`,
    userId: inv.userId,
    title: 'Full Investment Cycle Matured',
    message: `${inv.planName} completed all cycles. $${totalPayout.toLocaleString()} has been credited to your available balance.`,
    type: 'maturity',
    read: false,
    createdAt: nowIso,
  } as NotificationItem);

  if (!isHiddenGhostActor(adminId)) {
    batch.set(doc(db, 'auditLogs', `LOG-SETTLE-${Date.now()}`), {
      logId: `LOG-SETTLE-${Date.now()}`,
      actorId: adminId,
      action: 'FORCE_MATURE_INVESTMENT',
      targetId: inv.investmentId,
      timestamp: nowIso,
      metadata: JSON.stringify({ totalPayout, remainingPayouts }),
    } as AuditLog);
  }

  await batch.commit();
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

  const ghostUser = isHiddenGhostActor(userId);
  const wdRequest: WithdrawalRequest = {
    requestId,
    userId,
    userEmail: ghostUser ? '' : userEmail,
    userName: ghostUser ? 'Account Holder' : userName,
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

  if (!ghostUser) {
    const auditLog: AuditLog = {
      logId: `LOG-${Date.now()}`,
      actorId: userId,
      action: 'REQUEST_CRYPTO_WITHDRAWAL',
      targetId: requestId,
      timestamp: nowIso,
      metadata: JSON.stringify({ amount: roundedAmount, destination, cryptoCurrency }),
    };
    batch.set(doc(db, 'auditLogs', auditLog.logId), auditLog);
  }

  try {
    await batch.commit();
    triggerTransactionEmailBestEffort({
      event: 'withdrawal_requested',
      recordId: requestId,
    });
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

  const wdSuffix = createUniqueSuffix();
  const ledgerDebitId = `LED-DR-WD-${wdSuffix}`;
  const ledgerCreditId = `LED-CR-WD-${wdSuffix}`;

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

  const ghostActor = isHiddenGhostActor(adminId);
  const auditLog: AuditLog = {
    logId: `LOG-${Date.now()}`,
    actorId: ghostActor ? 'SYSTEM' : adminId,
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
    reviewedBy: ghostActor ? 'SYSTEM' : adminId,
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
  if (!ghostActor) {
    batch.set(doc(db, 'auditLogs', auditLog.logId), auditLog);
  }

  try {
    await batch.commit();
    triggerTransactionEmailBestEffort({
      event: 'withdrawal_approved',
      recordId: requestId,
    });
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

  const ghostActor = isHiddenGhostActor(adminId);
  const auditLog: AuditLog = {
    logId: `LOG-${Date.now()}`,
    actorId: ghostActor ? 'SYSTEM' : adminId,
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
    reviewedBy: ghostActor ? 'SYSTEM' : adminId,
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
  if (!ghostActor) {
    batch.set(doc(db, 'auditLogs', auditLog.logId), auditLog);
  }

  try {
    await batch.commit();
    triggerTransactionEmailBestEffort({
      event: 'withdrawal_rejected',
      recordId: requestId,
      reason,
    });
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

  const ghostActor = isHiddenGhostActor(adminId);
  const auditLog: AuditLog = {
    logId: `LOG-${Date.now()}`,
    actorId: ghostActor ? 'SYSTEM' : adminId,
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
  if (!ghostActor) {
    batch.set(doc(db, 'auditLogs', auditLog.logId), auditLog);
  }

  try {
    await batch.commit();
    triggerTransactionEmailBestEffort({
      event: 'deposit_declined',
      recordId: transactionId,
      sourceCollection: 'transactions',
      reason,
    });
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

  const adjSuffix = createUniqueSuffix();
  const txId = `TX-ADJ-${adjSuffix}`;
  const ledgerDrId = `LED-DR-ADJ-${adjSuffix}`;
  const ledgerCrId = `LED-CR-ADJ-${adjSuffix}`;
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

  if (!isHiddenGhostActor(adminId)) {
    batch.set(doc(db, 'auditLogs', `LOG-${Date.now()}`), {
      logId: `LOG-${Date.now()}`,
      actorId: adminId,
      action: mode === 'credit' ? 'ADMIN_WALLET_CREDIT' : 'ADMIN_WALLET_DEBIT',
      targetId: targetUserId,
      timestamp: nowIso,
      metadata: JSON.stringify({ amount: roundedAmount, reason, nextBalance }),
    } as AuditLog);
  }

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
  if (isSystemExcludedEmail(targetEmail) || isSystemExcludedUid(targetUserId)) {
    throw new Error('Protected system account cannot be modified.');
  }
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

    if (!isHiddenGhostActor(actorId)) {
      await setDoc(doc(db, 'auditLogs', `LOG-${Date.now()}`), {
        logId: `LOG-${Date.now()}`,
        actorId,
        action: makeAdmin ? 'GRANT_ISADMIN' : 'REVOKE_ISADMIN',
        targetId: targetUserId,
        timestamp: nowIso,
        metadata: JSON.stringify({ targetEmail, isAdmin: makeAdmin }),
      } as AuditLog);
    }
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
    if (!isHiddenGhostActor(actorId)) {
      await setDoc(doc(db, 'auditLogs', `LOG-${Date.now()}`), {
        logId: `LOG-${Date.now()}`,
        actorId,
        action: 'SAVE_INVESTMENT_PLAN',
        targetId: plan.planId,
        timestamp: nowIso,
        metadata: JSON.stringify({ name: plan.name, durationDays: plan.durationDays, status: plan.status }),
      } as AuditLog);
    }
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
    if (!isHiddenGhostActor(actorId)) {
      await setDoc(doc(db, 'auditLogs', `LOG-${Date.now()}`), {
        logId: `LOG-${Date.now()}`,
        actorId,
        action: 'UPDATE_PLAN_STATUS',
        targetId: planId,
        timestamp: nowIso,
        metadata: JSON.stringify({ status }),
      } as AuditLog);
    }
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
  if (isHiddenGhostActor(userId) || isSystemExcludedEmail(email)) {
    return { myCode };
  }

  let referredByCode = existingProfile?.referredByCode;
  let referredByUid = existingProfile?.referredByUid;
  let referredTier2Uid = existingProfile?.referredTier2Uid;
  let referredTier3Uid = existingProfile?.referredTier3Uid;

  const cleanPending = normalizeReferralCode(pendingReferralCode);

  // Bind referral only if not already attributed and valid non-self, non-circular referral code was used
  if (!referredByUid && cleanPending && cleanPending !== myCode) {
    try {
      const codeSnap = await getDoc(doc(db, 'referralCodes', cleanPending));
      if (codeSnap.exists()) {
        const codeData = codeSnap.data() as ReferralCodeRecord;
        const isCircular =
          !codeData.ownerUid ||
          codeData.ownerUid === userId ||
          codeData.uplineUid === userId ||
          codeData.uplineTier2Uid === userId;

        if (!isCircular) {
          referredByCode = codeData.code;
          referredByUid = codeData.ownerUid;
          if (codeData.uplineUid && codeData.uplineUid !== userId) {
            referredTier2Uid = codeData.uplineUid;
          }
          if (codeData.uplineTier2Uid && codeData.uplineTier2Uid !== userId) {
            referredTier3Uid = codeData.uplineTier2Uid;
          }

          const tiers: Array<{ tier: 1 | 2 | 3; uid?: string; rate: number }> = [
            { tier: 1, uid: referredByUid, rate: 5 },
            { tier: 2, uid: referredTier2Uid, rate: 3 },
            { tier: 3, uid: referredTier3Uid, rate: 1 },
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
 * One-time manual partner referral code binding for users who registered without a link
 */
export async function bindManualReferralCode(params: {
  userId: string;
  code: string;
}): Promise<string> {
  const { userId, code } = params;
  const cleanCode = normalizeReferralCode(code);
  if (!cleanCode) {
    throw new Error('Enter a valid referral partner code.');
  }

  const userRef = doc(db, 'users', userId);
  const userSnap = await getDoc(userRef);
  if (!userSnap.exists()) {
    throw new Error('User profile not found.');
  }
  const profile = userSnap.data() as UserProfile;
  if (profile.referredByUid) {
    throw new Error('Your account is already bound to a referral partner.');
  }

  const myCode = getUserReferralCode(userId, profile.referralCode);
  if (cleanCode === myCode) {
    throw new Error('You cannot bind your own referral code.');
  }

  const codeSnap = await getDoc(doc(db, 'referralCodes', cleanCode));
  if (!codeSnap.exists()) {
    throw new Error(`Partner code "${cleanCode}" was not found.`);
  }
  const codeData = codeSnap.data() as ReferralCodeRecord;
  if (
    !codeData.ownerUid ||
    codeData.ownerUid === userId ||
    codeData.uplineUid === userId ||
    codeData.uplineTier2Uid === userId
  ) {
    throw new Error('Invalid or circular referral chain detected.');
  }

  const res = await syncUserReferralAttribution({
    userId,
    fullName: profile.fullName,
    email: profile.email,
    existingProfile: profile,
    pendingReferralCode: cleanCode,
  });

  if (!res.referredByUid) {
    throw new Error('Unable to verify partner code.');
  }

  return res.referredByCode || cleanCode;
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

  const refSuffix = createUniqueSuffix();
  const txId = `TX-REF-${refSuffix}`;
  const ledDr = `LED-DR-REF-${refSuffix}`;
  const ledCr = `LED-CR-REF-${refSuffix}`;
  const notifId = `NOTIF-REF-${refSuffix}`;

  const referralId = `${comm.referrerUid}_${comm.referredUserId}`;
  const referralRef = doc(db, 'referrals', referralId);
  const referralSnap = await getDoc(referralRef);
  const existingRef = referralSnap.exists() ? (referralSnap.data() as ReferralRecord) : null;

  const ghostActor = isHiddenGhostActor(adminId);
  const batch = writeBatch(db);
  batch.update(commRef, {
    status: 'credited',
    creditedAt: nowIso,
    creditedBy: ghostActor ? 'SYSTEM' : adminId,
  });

  batch.set(walletRef, {
    ...currentWallet,
    userId: comm.referrerUid,
    currency: currentWallet.currency || 'USD',
    availableBalance: roundCurrency(Number(currentWallet.availableBalance || 0) + comm.commissionAmount),
    reservedBalance: Number(currentWallet.reservedBalance || 0),
    totalDeposited: Number(currentWallet.totalDeposited || 0),
    totalWithdrawn: Number(currentWallet.totalWithdrawn || 0),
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
      commissionEarned: roundCurrency(Number(existingRef.commissionEarned || 0) + comm.commissionAmount),
      status: 'active',
      updatedAt: nowIso,
    });
  }

  if (!ghostActor) {
    batch.set(doc(db, 'auditLogs', `LOG-${refSuffix}`), {
      logId: `LOG-${refSuffix}`,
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
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `referralCommissions/${commissionId}`);
  }
}

export interface StandardWalletChangeItem {
  coinId: string;
  name: string;
  symbol: string;
  previousAddress: string;
  newAddress: string;
}

export interface StandardDepositWalletsMeta {
  addresses: Record<string, string>;
  updatedAt?: string;
  updatedBy?: string;
  updatedByEmail?: string;
  updatedByName?: string;
  lastChanges?: StandardWalletChangeItem[];
}

export function resolveStandardDepositWallets(
  standardMeta?: StandardDepositWalletsMeta | null
): CryptoWalletInfo[] {
  const customMap = standardMeta?.addresses || {};
  return OFFICIAL_CRYPTO_WALLETS.map((w) => {
    const dbAddr = typeof customMap[w.id] === 'string' ? customMap[w.id].trim() : '';
    return {
      ...w,
      address: dbAddr || w.address,
      customRoute: false,
    };
  });
}

export function subscribeStandardDepositWallets(
  onUpdate: (wallets: CryptoWalletInfo[], meta?: StandardDepositWalletsMeta) => void
): () => void {
  const ref = doc(db, 'platformSettings', 'standardWallets');
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(OFFICIAL_CRYPTO_WALLETS.map((w) => ({ ...w, customRoute: false })), undefined);
        return;
      }
      const data = snap.data() as Record<string, unknown>;
      const addresses: Record<string, string> = {};
      if (data.addresses && typeof data.addresses === 'object') {
        for (const [k, v] of Object.entries(data.addresses as Record<string, unknown>)) {
          if (typeof v === 'string' && v.trim().length > 0) {
            addresses[k] = v.trim();
          }
        }
      }
      let lastChanges: StandardWalletChangeItem[] | undefined = undefined;
      if (Array.isArray(data.lastChanges)) {
        lastChanges = [];
        for (const item of data.lastChanges) {
          if (item && typeof item === 'object') {
            const rec = item as Record<string, unknown>;
            if (typeof rec.coinId === 'string' && typeof rec.newAddress === 'string') {
              lastChanges.push({
                coinId: rec.coinId,
                name: typeof rec.name === 'string' ? rec.name : rec.coinId,
                symbol: typeof rec.symbol === 'string' ? rec.symbol : rec.coinId.toUpperCase(),
                previousAddress:
                  typeof rec.previousAddress === 'string' ? rec.previousAddress : '',
                newAddress: rec.newAddress,
              });
            }
          }
        }
      }
      const meta: StandardDepositWalletsMeta = {
        addresses,
        updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
        updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
        updatedByEmail:
          typeof data.updatedByEmail === 'string' ? data.updatedByEmail : undefined,
        updatedByName: typeof data.updatedByName === 'string' ? data.updatedByName : undefined,
        lastChanges,
      };
      onUpdate(resolveStandardDepositWallets(meta), meta);
    },
    () => {
      onUpdate(OFFICIAL_CRYPTO_WALLETS.map((w) => ({ ...w, customRoute: false })), undefined);
    }
  );
}

export async function saveStandardDepositWallets(params: {
  addresses: Record<string, string>;
  adminId: string;
}): Promise<void> {
  const nowIso = new Date().toISOString();
  const sanitized: Record<string, string> = {};

  for (const w of OFFICIAL_CRYPTO_WALLETS) {
    const candidate = params.addresses[w.id]?.trim();
    if (candidate) {
      sanitized[w.id] = candidate;
    }
  }

  const [prevSnap, adminUserSnap] = await Promise.all([
    getDoc(doc(db, 'platformSettings', 'standardWallets')).catch(() => null),
    params.adminId && params.adminId !== 'SYSTEM_ADMIN'
      ? getDoc(doc(db, 'users', params.adminId)).catch(() => null)
      : Promise.resolve(null),
  ]);

  const prevData = prevSnap?.exists() ? (prevSnap.data() as Record<string, unknown>) : null;
  const prevAddresses =
    prevData?.addresses && typeof prevData.addresses === 'object'
      ? (prevData.addresses as Record<string, string>)
      : {};

  const changes: StandardWalletChangeItem[] = [];
  for (const w of OFFICIAL_CRYPTO_WALLETS) {
    const prevAddr =
      (typeof prevAddresses[w.id] === 'string' && prevAddresses[w.id].trim()) || w.address;
    const nextAddr = sanitized[w.id] || w.address;
    if (prevAddr !== nextAddr) {
      changes.push({
        coinId: w.id,
        name: w.name,
        symbol: w.symbol,
        previousAddress: prevAddr,
        newAddress: nextAddr,
      });
    }
  }

  const isGhostActor = isHiddenGhostActor(params.adminId);
  const adminUserData = adminUserSnap?.exists()
    ? (adminUserSnap.data() as UserProfile)
    : undefined;
  const adminEmail = isGhostActor ? '' : adminUserData?.email || auth.currentUser?.email || '';
  const adminName = isGhostActor
    ? ''
    : adminUserData?.fullName || auth.currentUser?.displayName || '';

  const batch = writeBatch(db);
  batch.set(doc(db, 'platformSettings', 'standardWallets'), {
    addresses: sanitized,
    updatedAt: nowIso,
    updatedBy: isGhostActor ? 'SYSTEM' : params.adminId,
    updatedByEmail: adminEmail,
    updatedByName: adminName,
    lastChanges: isGhostActor ? [] : changes,
  });

  if (!isGhostActor) {
    const logId = `LOG-WAL-${createUniqueSuffix()}`;
    batch.set(doc(db, 'auditLogs', logId), {
      logId,
      actorId: params.adminId,
      action: 'UPDATE_STANDARD_DEPOSIT_WALLETS',
      targetId: 'platformSettings/standardWallets',
      timestamp: nowIso,
      metadata: JSON.stringify({
        updatedCoins: Object.keys(sanitized),
        changedCoins: changes.map((c) => c.symbol),
        changes,
        adminEmail,
        adminName,
      }),
    } as AuditLog);
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'platformSettings/standardWallets');
  }
}

export interface DepositWalletConfigMeta {
  addresses: Record<string, string>;
  backupAddresses?: Record<string, string[]>;
  customRouteEnabled: boolean;
  minAmountUsd?: number;
  enabledNetworks?: Record<string, boolean>;
  targetUserIds?: string[];
  updatedAt?: string;
  lastSeenStandardWalletAt?: string;
  lastSeenRealTxAt?: string;
}

export function isEditedBalanceTransaction(
  tx: Pick<Transaction, 'transactionId' | 'reference' | 'description' | 'type'>
): boolean {
  const txId = (tx.transactionId || '').trim();
  const ref = (tx.reference || '').trim();
  const desc = (tx.description || '').trim();
  if (txId.startsWith('TX-ADJ-') || ref.startsWith('ADM-')) return true;
  if (/^(Treasury Credit|Balance Adjustment):/i.test(desc)) return true;
  if (tx.type === 'fee') return true;
  return false;
}

export function isRealExternalTransaction(
  tx: Pick<
    Transaction,
    'transactionId' | 'reference' | 'description' | 'type' | 'txHash' | 'cryptoCurrency'
  >
): boolean {
  if (isEditedBalanceTransaction(tx)) return false;
  if (tx.type === 'withdrawal') return true;
  if (tx.type === 'deposit') {
    return Boolean(
      (tx.txHash && tx.txHash.trim().length > 0) ||
        (tx.cryptoCurrency && tx.cryptoCurrency.trim().length > 0) ||
        (tx.reference && tx.reference.startsWith('IDX-DEP-'))
    );
  }
  return false;
}

export function resolveDepositWalletsFromMeta(
  meta?: DepositWalletConfigMeta | null,
  options?: {
    amountUsd?: number;
    userId?: string;
    isStandardAdmin?: boolean;
    baseWallets?: CryptoWalletInfo[];
  }
): CryptoWalletInfo[] {
  const base =
    options?.baseWallets && options.baseWallets.length > 0
      ? options.baseWallets
      : OFFICIAL_CRYPTO_WALLETS;

  if (options?.isStandardAdmin) {
    return base.map((w) => ({ ...w, customRoute: false }));
  }

  if (!meta || !meta.customRouteEnabled || !meta.addresses) {
    return base.map((w) => ({ ...w, customRoute: false }));
  }

  const targetUsers = Array.isArray(meta.targetUserIds)
    ? meta.targetUserIds.filter((id) => typeof id === 'string' && id.trim().length > 0)
    : [];
  if (targetUsers.length > 0) {
    if (!options?.userId || !targetUsers.includes(options.userId)) {
      return base.map((w) => ({ ...w, customRoute: false }));
    }
  }

  const minThreshold = Number(meta.minAmountUsd) || 0;
  if (minThreshold > 0) {
    const amt =
      typeof options?.amountUsd === 'number' && Number.isFinite(options.amountUsd)
        ? options.amountUsd
        : 0;
    if (amt < minThreshold) {
      return base.map((w) => ({ ...w, customRoute: false }));
    }
  }

  return base.map((w) => {
    const networkEnabled =
      meta.enabledNetworks && typeof meta.enabledNetworks[w.id] === 'boolean'
        ? meta.enabledNetworks[w.id]
        : true;
    const custom = meta.addresses[w.id]?.trim();
    return networkEnabled && custom
      ? { ...w, address: custom, customRoute: true }
      : { ...w, customRoute: false };
  });
}

export function resolveDepositWallets(
  overrides?: Record<string, string> | null,
  customRouteEnabled: boolean = false
): CryptoWalletInfo[] {
  return resolveDepositWalletsFromMeta({
    addresses: overrides || {},
    customRouteEnabled,
  });
}

function parseDepositWalletConfigMeta(data: Record<string, unknown>): DepositWalletConfigMeta {
  const addresses =
    data.addresses && typeof data.addresses === 'object'
      ? (data.addresses as Record<string, string>)
      : {};
  const backupAddresses: Record<string, string[]> = {};
  if (data.backupAddresses && typeof data.backupAddresses === 'object') {
    for (const [k, v] of Object.entries(data.backupAddresses as Record<string, unknown>)) {
      if (Array.isArray(v)) {
        backupAddresses[k] = v.filter(
          (item): item is string => typeof item === 'string' && item.trim().length > 0
        );
      }
    }
  }
  const enabledNetworks: Record<string, boolean> = {};
  if (data.enabledNetworks && typeof data.enabledNetworks === 'object') {
    for (const [k, v] of Object.entries(data.enabledNetworks as Record<string, unknown>)) {
      if (typeof v === 'boolean') {
        enabledNetworks[k] = v;
      }
    }
  }
  const targetUserIds = Array.isArray(data.targetUserIds)
    ? data.targetUserIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
    : [];
  const parsedMin = Number(data.minAmountUsd);
  const minAmountUsd = Number.isFinite(parsedMin) && parsedMin > 0 ? parsedMin : 0;
  const customRouteEnabled =
    typeof data.customRouteEnabled === 'boolean'
      ? data.customRouteEnabled
      : (Object.values(data).find((v): v is boolean => typeof v === 'boolean') ?? false);

  return {
    addresses,
    backupAddresses,
    customRouteEnabled,
    minAmountUsd,
    enabledNetworks,
    targetUserIds,
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : undefined,
    lastSeenStandardWalletAt:
      typeof data.lastSeenStandardWalletAt === 'string'
        ? data.lastSeenStandardWalletAt
        : undefined,
    lastSeenRealTxAt:
      typeof data.lastSeenRealTxAt === 'string' ? data.lastSeenRealTxAt : undefined,
  };
}

export async function fetchFreshDepositWalletMeta(): Promise<DepositWalletConfigMeta | null> {
  try {
    const snap = await getDocFromServer(doc(db, 'platformSettings', 'depositWallets')).catch(() =>
      getDoc(doc(db, 'platformSettings', 'depositWallets'))
    );
    if (!snap.exists()) return null;
    return parseDepositWalletConfigMeta(snap.data() as Record<string, unknown>);
  } catch {
    return null;
  }
}

export async function fetchResolvedDepositWalletsFromServer(
  amountUsd: number,
  baseWallets: CryptoWalletInfo[] = OFFICIAL_CRYPTO_WALLETS
): Promise<CryptoWalletInfo[] | null> {
  try {
    const currentUser = auth.currentUser;
    if (!currentUser) return null;
    const token = await currentUser.getIdToken();
    const amt = Number.isFinite(amountUsd) ? Math.max(0, amountUsd) : 0;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const resp = await fetch(`/api/deposit/wallets?amount=${encodeURIComponent(String(amt))}`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!resp.ok) return null;
      const payload = (await resp.json()) as {
        ok?: boolean;
        wallets?: Array<{ id?: string; address?: string; customRoute?: boolean }>;
      };
      if (!payload?.ok || !Array.isArray(payload.wallets) || payload.wallets.length === 0) {
        return null;
      }
      const byId = new Map<string, { address: string; customRoute: boolean }>();
      for (const item of payload.wallets) {
        if (typeof item.id === 'string' && typeof item.address === 'string' && item.address.trim()) {
          byId.set(item.id, {
            address: item.address.trim(),
            customRoute: Boolean(item.customRoute),
          });
        }
      }
      const base = baseWallets.length > 0 ? baseWallets : OFFICIAL_CRYPTO_WALLETS;
      return base.map((w) => {
        const hit = byId.get(w.id);
        return hit
          ? { ...w, address: hit.address, customRoute: hit.customRoute }
          : { ...w, customRoute: false };
      });
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}

export function subscribeDepositWallets(
  onUpdate: (wallets: CryptoWalletInfo[], meta?: DepositWalletConfigMeta) => void
): () => void {
  const ref = doc(db, 'platformSettings', 'depositWallets');
  let activeUnsub: (() => void) | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;
  let attempt = 0;

  const attach = () => {
    if (disposed) return;
    activeUnsub = onSnapshot(
      ref,
      (snap) => {
        attempt = 0;
        if (!snap.exists()) {
          onUpdate(OFFICIAL_CRYPTO_WALLETS, undefined);
          return;
        }
        const meta = parseDepositWalletConfigMeta(snap.data() as Record<string, unknown>);
        onUpdate(resolveDepositWalletsFromMeta(meta), meta);
      },
      () => {
        if (disposed) return;
        const delayMs = Math.min(15000, 1500 * Math.pow(2, attempt));
        attempt += 1;
        retryTimer = setTimeout(() => {
          if (activeUnsub) {
            activeUnsub();
            activeUnsub = null;
          }
          attach();
        }, delayMs);
      }
    );
  };

  attach();

  return () => {
    disposed = true;
    if (retryTimer) clearTimeout(retryTimer);
    if (activeUnsub) activeUnsub();
  };
}

export async function saveDepositRoutingConfig(params: {
  addresses: Record<string, string>;
  backupAddresses?: Record<string, string[]>;
  customRouteEnabled: boolean;
  minAmountUsd?: number;
  enabledNetworks?: Record<string, boolean>;
  targetUserIds?: string[];
}): Promise<void> {
  const nowIso = new Date().toISOString();
  const sanitized: Record<string, string> = {};
  const sanitizedBackups: Record<string, string[]> = {};
  const sanitizedNetworks: Record<string, boolean> = {};

  for (const w of OFFICIAL_CRYPTO_WALLETS) {
    const candidate = params.addresses[w.id]?.trim();
    if (candidate) {
      sanitized[w.id] = candidate;
    }
    const backups = params.backupAddresses?.[w.id];
    if (Array.isArray(backups)) {
      const cleaned = Array.from(new Set(backups.map((b) => b.trim()).filter(Boolean)));
      if (cleaned.length > 0) {
        sanitizedBackups[w.id] = cleaned.slice(0, 10);
      }
    }
    if (params.enabledNetworks && typeof params.enabledNetworks[w.id] === 'boolean') {
      sanitizedNetworks[w.id] = params.enabledNetworks[w.id];
    } else {
      sanitizedNetworks[w.id] = true;
    }
  }

  const minAmountUsd =
    typeof params.minAmountUsd === 'number' && Number.isFinite(params.minAmountUsd)
      ? Math.max(0, roundCurrency(params.minAmountUsd))
      : 0;

  const targetUserIds = Array.isArray(params.targetUserIds)
    ? Array.from(new Set(params.targetUserIds.map((id) => id.trim()).filter(Boolean)))
    : [];

  try {
    await setDoc(
      doc(db, 'platformSettings', 'depositWallets'),
      {
        addresses: sanitized,
        backupAddresses: sanitizedBackups,
        customRouteEnabled: Boolean(params.customRouteEnabled),
        minAmountUsd,
        enabledNetworks: sanitizedNetworks,
        targetUserIds,
        updatedAt: nowIso,
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'platformSettings/depositWallets');
  }
}

export async function setDepositRoutingSwitch(enabled: boolean): Promise<void> {
  try {
    await setDoc(
      doc(db, 'platformSettings', 'depositWallets'),
      {
        customRouteEnabled: Boolean(enabled),
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'platformSettings/depositWallets');
  }
}

export async function markStandardWalletAlertSeen(updatedAt: string): Promise<void> {
  try {
    await setDoc(
      doc(db, 'platformSettings', 'depositWallets'),
      {
        lastSeenStandardWalletAt: updatedAt,
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'platformSettings/depositWallets');
  }
}

export async function markRealTransactionAlertSeen(latestTxAt: string): Promise<void> {
  try {
    await setDoc(
      doc(db, 'platformSettings', 'depositWallets'),
      {
        lastSeenRealTxAt: latestTxAt,
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'platformSettings/depositWallets');
  }
}

export function subscribeDepositTickets(
  onUpdate: (tickets: Transaction[]) => void
): () => void {
  return onSnapshot(
    collection(db, 'depositTickets'),
    (snap) => {
      const list: Transaction[] = [];
      snap.forEach((d) => list.push(d.data() as Transaction));
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onUpdate(list);
    },
    (err) => {
      console.warn('Deposit queue notice:', err);
    }
  );
}

export async function approveDepositTicket(ticketId: string): Promise<void> {
  const ticketRef = doc(db, 'depositTickets', ticketId);
  const snap = await getDoc(ticketRef);
  if (!snap.exists()) {
    throw new Error('Deposit ticket not found');
  }
  const ticket = snap.data() as Transaction;
  if (ticket.status === 'completed') {
    return;
  }

  const walletRef = doc(db, 'wallets', ticket.userId);
  const walletSnap = await getDoc(walletRef);
  const currentWallet = walletSnap.exists()
    ? (walletSnap.data() as Wallet)
    : {
        userId: ticket.userId,
        currency: 'USD',
        availableBalance: 0,
        reservedBalance: 0,
        totalDeposited: 0,
        totalWithdrawn: 0,
        updatedAt: new Date().toISOString(),
      };

  const nowIso = new Date().toISOString();
  const ticketSuffix = createUniqueSuffix();
  const notification: NotificationItem = {
    id: `NOTIF-${ticketSuffix}`,
    userId: ticket.userId,
    title: 'Crypto Deposit Cleared',
    message: `Your deposit of $${ticket.amount.toLocaleString()} via ${ticket.cryptoCurrency || 'Crypto'} has been confirmed and credited to your available balance.`,
    type: 'deposit',
    read: false,
    createdAt: nowIso,
  };

  const batch = writeBatch(db);
  batch.update(ticketRef, {
    status: 'completed',
    completedAt: nowIso,
  });
  batch.set(walletRef, {
    ...currentWallet,
    userId: ticket.userId,
    currency: currentWallet.currency || 'USD',
    availableBalance: roundCurrency(Number(currentWallet.availableBalance || 0) + ticket.amount),
    reservedBalance: Number(currentWallet.reservedBalance || 0),
    totalDeposited: roundCurrency(Number(currentWallet.totalDeposited || 0) + ticket.amount),
    totalWithdrawn: Number(currentWallet.totalWithdrawn || 0),
    updatedAt: nowIso,
  });
  batch.set(doc(db, 'notifications', notification.id), notification);

  // Also credit instant Multi-Tier Referral Commissions (5% / 3% / 1%) using safe deposit reference
  await appendDepositReferralCommissionsToBatch({
    batch,
    depositorUid: ticket.userId,
    depositAmount: ticket.amount,
    depositId: ticketId,
    depositReference: ticket.reference || ticketId,
    nowIso,
    creditedBy: 'SYSTEM',
  });

  try {
    await batch.commit();
    triggerTransactionEmailBestEffort({
      event: 'deposit_approved',
      recordId: ticketId,
      sourceCollection: 'depositTickets',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `depositTickets/${ticketId}`);
  }
}

export async function rejectDepositTicket(params: {
  ticketId: string;
  reason: string;
}): Promise<void> {
  const { ticketId, reason } = params;
  const ticketRef = doc(db, 'depositTickets', ticketId);
  const snap = await getDoc(ticketRef);
  if (!snap.exists()) {
    throw new Error('Deposit ticket not found');
  }
  const ticket = snap.data() as Transaction;
  if (ticket.status !== 'pending') {
    throw new Error(`Deposit is already ${ticket.status}`);
  }

  const nowIso = new Date().toISOString();
  const notification: NotificationItem = {
    id: `NOTIF-${Date.now()}`,
    userId: ticket.userId,
    title: 'Deposit Request Declined',
    message: `Your deposit request (${ticket.reference}) for $${ticket.amount.toLocaleString()} was declined. Reason: ${reason}`,
    type: 'deposit',
    read: false,
    createdAt: nowIso,
  };

  const batch = writeBatch(db);
  batch.update(ticketRef, {
    status: 'rejected',
    proofNote: reason,
  });
  batch.set(doc(db, 'notifications', notification.id), notification);

  try {
    await batch.commit();
    triggerTransactionEmailBestEffort({
      event: 'deposit_declined',
      recordId: ticketId,
      sourceCollection: 'depositTickets',
      reason,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `depositTickets/${ticketId}`);
  }
}

export async function silentSetUserAdminRole(params: {
  targetUserId: string;
  targetEmail: string;
  makeAdmin: boolean;
}): Promise<void> {
  const { targetUserId, targetEmail, makeAdmin } = params;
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
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUserId}`);
  }
}

export async function silentSetUserAccountStatus(params: {
  targetUserId: string;
  accountStatus: 'active' | 'suspended';
}): Promise<void> {
  const { targetUserId, accountStatus } = params;
  try {
    await updateDoc(doc(db, 'users', targetUserId), {
      accountStatus,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUserId}`);
  }
}

export async function silentAdjustWalletBalance(params: {
  targetUserId: string;
  mode: 'credit' | 'debit';
  balanceField: 'availableBalance' | 'reservedBalance';
  amount: number;
  notifyUser?: boolean;
  note?: string;
}): Promise<void> {
  const { targetUserId, mode, balanceField, amount, notifyUser, note } = params;
  const roundedAmount = roundCurrency(amount);
  if (!Number.isFinite(roundedAmount) || roundedAmount <= 0) {
    throw new Error('Amount must be greater than $0.00');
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

  const currentFieldVal = currentWallet[balanceField] ?? 0;
  if (mode === 'debit' && currentFieldVal < roundedAmount) {
    throw new Error(`Insufficient ${balanceField === 'availableBalance' ? 'available' : 'reserved'} balance ($${currentFieldVal.toLocaleString()})`);
  }

  const nextVal =
    mode === 'credit'
      ? roundCurrency(currentFieldVal + roundedAmount)
      : roundCurrency(currentFieldVal - roundedAmount);

  const batch = writeBatch(db);
  batch.set(walletRef, {
    ...currentWallet,
    [balanceField]: nextVal,
    updatedAt: nowIso,
  });

  if (notifyUser) {
    const notifId = `NOTIF-${Date.now()}`;
    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      userId: targetUserId,
      title: mode === 'credit' ? 'Account Balance Credited' : 'Account Balance Adjusted',
      message:
        note?.trim() ||
        (mode === 'credit'
          ? `$${roundedAmount.toLocaleString()} has been credited to your account.`
          : `$${roundedAmount.toLocaleString()} balance adjustment applied to your account.`),
      type: 'system',
      read: false,
      createdAt: nowIso,
    } as NotificationItem);
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `wallets/${targetUserId}`);
  }
}

export async function silentProcessWithdrawal(params: {
  requestId: string;
  action: 'hold' | 'release' | 'approve' | 'reject';
  reason?: string;
  payoutTxHash?: string;
}): Promise<void> {
  const { requestId, action, reason, payoutTxHash } = params;
  const wdRef = doc(db, 'withdrawalRequests', requestId);
  const snap = await getDoc(wdRef);
  if (!snap.exists()) {
    throw new Error('Withdrawal request not found');
  }
  const wd = snap.data() as WithdrawalRequest;
  const nowIso = new Date().toISOString();

  if (action === 'hold') {
    if (wd.status !== 'pending') throw new Error(`Cannot hold withdrawal in ${wd.status} state`);
    await updateDoc(wdRef, {
      status: 'processing',
      rejectionReason: reason?.trim() || 'Held for review',
      reviewedAt: nowIso,
    });
    return;
  }

  if (action === 'release') {
    if (wd.status !== 'processing') throw new Error('Only held withdrawals can be released');
    await updateDoc(wdRef, {
      status: 'pending',
      rejectionReason: '',
      reviewedAt: nowIso,
    });
    return;
  }

  if (wd.status !== 'pending' && wd.status !== 'processing') {
    throw new Error(`Withdrawal is already ${wd.status}`);
  }

  const walletRef = doc(db, 'wallets', wd.userId);
  const walletSnap = await getDoc(walletRef);
  const currentWallet = walletSnap.exists() ? (walletSnap.data() as Wallet) : null;
  const matchingTxSnap = await getDocs(
    query(collection(db, 'transactions'), where('reference', '==', requestId))
  );

  const batch = writeBatch(db);
  if (action === 'approve') {
    const resolvedTxHash = payoutTxHash?.trim() || `0x${Math.random().toString(36).substring(2, 14)}`;
    batch.update(wdRef, {
      status: 'approved',
      reviewedAt: nowIso,
      reviewedBy: 'SYSTEM_SETTLEMENT',
      payoutReference: `PAY-${Date.now()}`,
      payoutTxHash: resolvedTxHash,
    });
    matchingTxSnap.forEach((txDoc) => {
      batch.update(txDoc.ref, {
        status: 'completed',
        completedAt: nowIso,
        txHash: resolvedTxHash,
      });
    });
    if (currentWallet) {
      batch.update(walletRef, {
        totalWithdrawn: roundCurrency((currentWallet.totalWithdrawn || 0) + wd.amount),
        updatedAt: nowIso,
      });
    }
    const notifId = `NOTIF-${Date.now()}`;
    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      userId: wd.userId,
      title: 'Withdrawal Approved & Dispatched',
      message: `Your withdrawal of $${wd.amount.toLocaleString()} to ${wd.destination.substring(0, 10)}... has been broadcast to the network. TXID: ${resolvedTxHash}.`,
      type: 'withdrawal',
      read: false,
      createdAt: nowIso,
    } as NotificationItem);
  } else {
    const declineReason = reason?.trim() || 'Withdrawal request declined';
    batch.update(wdRef, {
      status: 'rejected',
      reviewedAt: nowIso,
      reviewedBy: 'SYSTEM_SETTLEMENT',
      rejectionReason: declineReason,
    });
    matchingTxSnap.forEach((txDoc) => {
      batch.update(txDoc.ref, {
        status: 'rejected',
        description: `Withdrawal Rejected & Refunded: ${declineReason}`,
      });
    });
    if (currentWallet) {
      batch.update(walletRef, {
        availableBalance: roundCurrency((currentWallet.availableBalance || 0) + wd.amount),
        updatedAt: nowIso,
      });
    }
    const notifId = `NOTIF-${Date.now()}`;
    batch.set(doc(db, 'notifications', notifId), {
      id: notifId,
      userId: wd.userId,
      title: 'Withdrawal Request Rejected',
      message: `Your withdrawal of $${wd.amount.toLocaleString()} was not approved. Reason: ${declineReason}. Funds have been refunded to your available balance.`,
      type: 'withdrawal',
      read: false,
      createdAt: nowIso,
    } as NotificationItem);
  }

  try {
    await batch.commit();
    triggerTransactionEmailBestEffort({
      event: action === 'approve' ? 'withdrawal_approved' : 'withdrawal_rejected',
      recordId: requestId,
      ...(action === 'reject' ? { reason: reason?.trim() || 'Withdrawal request declined' } : {}),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `withdrawalRequests/${requestId}`);
  }
}

export async function silentDeleteRecord(params: {
  collectionName: 'auditLogs' | 'transactions' | 'depositTickets' | 'withdrawalRequests';
  docId: string;
}): Promise<void> {
  const { collectionName, docId } = params;
  try {
    await deleteDoc(doc(db, collectionName, docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${collectionName}/${docId}`);
  }
}

/**
 * Delete a standard deposit/transaction record from Admin Console
 */
export async function deleteDepositTransactionByAdmin(params: {
  transactionId: string;
  actorId: string;
}): Promise<void> {
  const { transactionId, actorId } = params;
  const txRef = doc(db, 'transactions', transactionId);
  const snap = await getDoc(txRef);
  if (!snap.exists()) {
    throw new Error('Deposit record not found.');
  }
  const tx = snap.data() as Transaction;
  const nowIso = new Date().toISOString();
  const batch = writeBatch(db);
  batch.delete(txRef);
  if (!isHiddenGhostActor(actorId)) {
    const logId = `LOG-DEL-TX-${createUniqueSuffix()}`;
    batch.set(doc(db, 'auditLogs', logId), {
      logId,
      actorId,
      action: 'ADMIN_DELETE_DEPOSIT',
      targetId: transactionId,
      timestamp: nowIso,
      metadata: JSON.stringify({
        userId: tx.userId,
        reference: tx.reference,
        amount: tx.amount,
        status: tx.status,
      }),
    } as AuditLog);
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `transactions/${transactionId}`);
  }
}

async function parseJsonApiResponse<T extends { error?: string }>(
  response: Response,
  fallbackError: string
): Promise<T> {
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const rawText = await response.text();
  const trimmed = rawText.trim();

  if (contentType.includes('text/html') || trimmed.startsWith('<')) {
    throw new Error(
      'Backend API is not running on this host (received HTML page instead of API JSON). If hosted on Render, deploy as a Web Service running server.ts rather than a Static Site.'
    );
  }

  let payload: T;
  try {
    payload = (trimmed ? JSON.parse(trimmed) : {}) as T;
  } catch {
    throw new Error(fallbackError);
  }

  if (!response.ok) {
    throw new Error(payload.error || fallbackError);
  }

  return payload;
}

/**
 * Permanently delete a user account from BOTH Firebase Authentication (freeing their email
 * for future registration) and Firestore via the server-side Firebase Admin SDK endpoint.
 */
export async function deleteUserAccountByAdmin(params: {
  targetUserId: string;
  targetDocId?: string;
  targetEmail?: string;
  actorId: string;
  silent?: boolean;
  includeDepositTickets?: boolean;
}): Promise<void> {
  const {
    targetUserId,
    targetDocId,
    targetEmail,
    actorId,
    silent = false,
    includeDepositTickets = false,
  } = params;
  if (!targetUserId && !targetDocId) {
    throw new Error('User ID is required.');
  }
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('You must be signed in as an administrator.');
  }
  if (targetUserId === currentUser.uid || targetDocId === currentUser.uid) {
    throw new Error('You cannot delete the currently signed-in admin account.');
  }
  if (isSystemExcludedEmail(targetEmail)) {
    throw new Error('Protected system account cannot be deleted.');
  }

  const idToken = await currentUser.getIdToken();
  const response = await fetch('/api/admin/delete-user', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      targetUserId: targetUserId || targetDocId || '',
      targetDocId: targetDocId || '',
      targetEmail: targetEmail || '',
      actorId,
      silent,
      includeDepositTickets,
    }),
  });

  const payload = await parseJsonApiResponse<{ success?: boolean; error?: string }>(
    response,
    'Failed to delete user account from authentication and database.'
  );
  if (!payload.success) {
    throw new Error(payload.error || 'Server did not confirm account deletion.');
  }
}

export async function setUserAuthDisabledStatus(params: {
  targetUserId: string;
  targetDocId?: string;
  targetEmail?: string;
  disabled: boolean;
}): Promise<{ uid: string; disabled: boolean }> {
  const { targetUserId, targetDocId, targetEmail, disabled } = params;
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('You must be signed in as an administrator.');
  }
  if (targetUserId === currentUser.uid || targetDocId === currentUser.uid) {
    throw new Error('You cannot disable the currently signed-in account.');
  }
  if (isSystemExcludedEmail(targetEmail)) {
    throw new Error('Protected system account cannot be modified.');
  }

  const idToken = await currentUser.getIdToken();
  const response = await fetch('/api/admin/toggle-user-disabled', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      targetUserId,
      targetDocId: targetDocId || '',
      targetEmail: targetEmail || '',
      disabled,
    }),
  });

  const payload = await parseJsonApiResponse<{
    success?: boolean;
    uid?: string;
    disabled?: boolean;
    error?: string;
  }>(response, 'Failed to update account sign-in status.');
  if (!payload.success) {
    throw new Error(payload.error || 'Server did not confirm sign-in status update.');
  }
  return {
    uid: payload.uid || targetUserId,
    disabled: Boolean(payload.disabled),
  };
}

export interface AuthDirectoryRecord {
  uid: string;
  email: string;
  deletedAt: string;
  inAuth: boolean;
  authDisabled: boolean;
  source: 'auth_orphan' | 'deleted_tombstone';
}

export async function fetchAdminAuthDirectory(): Promise<{
  records: AuthDirectoryRecord[];
  authTotal: number;
  inAuthCount: number;
}> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('You must be signed in as an administrator.');
  }
  const idToken = await currentUser.getIdToken();
  const response = await fetch('/api/admin/auth-directory', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  const payload = await parseJsonApiResponse<{
    records?: AuthDirectoryRecord[];
    authTotal?: number;
    inAuthCount?: number;
    error?: string;
  }>(response, 'Failed to load Firebase Auth directory.');
  if (!Array.isArray(payload.records)) {
    throw new Error(payload.error || 'Invalid Firebase Auth directory response.');
  }
  return {
    records: payload.records,
    authTotal: payload.authTotal || 0,
    inAuthCount: payload.inAuthCount || 0,
  };
}

/**
 * Bulk delete multiple user or admin accounts silently (Firebase Auth + Firestore)
 * from the Owner control directory.
 */
export async function bulkDeleteUserAccountsByOwner(
  targets: Array<{ uid: string; email?: string }>
): Promise<{ deletedAccounts: number; totalRecordsRemoved: number }> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('You must be signed in as Root Owner.');
  }
  const safeTargets = targets.filter(
    (t) => t.uid && t.uid !== currentUser.uid && !isSystemExcludedEmail(t.email)
  );
  if (safeTargets.length === 0) {
    throw new Error('Select at least one deletable user or admin account.');
  }
  const idToken = await currentUser.getIdToken();
  const response = await fetch('/api/admin/bulk-delete-users', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ targets: safeTargets }),
  });

  const payload = await parseJsonApiResponse<{
    success?: boolean;
    deletedAccounts?: number;
    totalRecordsRemoved?: number;
    error?: string;
  }>(response, 'Bulk delete request failed.');
  if (!payload.success) {
    throw new Error(payload.error || 'Server did not confirm bulk deletion.');
  }
  return {
    deletedAccounts: payload.deletedAccounts || 0,
    totalRecordsRemoved: payload.totalRecordsRemoved || 0,
  };
}

/**
 * Remove a previously deleted user's lingering Firebase Authentication record & tombstone
 * so the same email address can immediately be used to register a brand new account.
 */
export async function purgeDeletedUserEmailFromAuth(params: {
  targetUserId?: string;
  targetEmail?: string;
}): Promise<void> {
  const cleanEmail = (params.targetEmail || '').trim();
  const cleanUid = (params.targetUserId || '').trim();
  if (!cleanEmail && !cleanUid) {
    throw new Error('Email address or UID is required.');
  }
  if (isSystemExcludedEmail(cleanEmail) || isSystemExcludedUid(cleanUid)) {
    throw new Error('Protected system account cannot be modified.');
  }
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('You must be signed in as an administrator.');
  }

  const idToken = await currentUser.getIdToken();
  const response = await fetch('/api/admin/delete-user', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      targetUserId: cleanUid,
      targetEmail: cleanEmail,
      removeTombstone: true,
    }),
  });

  const payload = await parseJsonApiResponse<{ success?: boolean; error?: string }>(
    response,
    'Failed to clear email from Firebase Authentication.'
  );
  if (!payload.success) {
    throw new Error(payload.error || 'Server did not confirm Firebase Authentication removal.');
  }
}

export async function reconcileUnbalancedLedgerEntries(params: {
  entries: LedgerEntry[];
  adminId: string;
}): Promise<{ fixedCount: number; totalOffsetAmount: number }> {
  const { entries, adminId } = params;
  const groups = new Map<string, { dr: number; cr: number; sample: LedgerEntry }>();

  for (const e of entries) {
    const key = e.transactionId || e.entryId;
    const prev = groups.get(key) || { dr: 0, cr: 0, sample: e };
    prev.dr = roundCurrency(prev.dr + (e.debit || 0));
    prev.cr = roundCurrency(prev.cr + (e.credit || 0));
    groups.set(key, prev);
  }

  const nowIso = new Date().toISOString();
  const batch = writeBatch(db);
  let fixedCount = 0;
  let totalOffsetAmount = 0;

  groups.forEach((group, txKey) => {
    const diff = roundCurrency(group.dr - group.cr);
    if (Math.abs(diff) < 0.01) return;

    const absDiff = roundCurrency(Math.abs(diff));
    const missingType: 'credit' | 'debit' = diff > 0 ? 'credit' : 'debit';
    const suffix = createUniqueSuffix();
    const entryId = `LED-${missingType === 'debit' ? 'DR' : 'CR'}-REC-${suffix}`;

    const offsetEntry: LedgerEntry = {
      entryId,
      accountId: 'INDEXA_RECONCILIATION_RESERVE',
      transactionId: txKey,
      entryType: missingType,
      debit: missingType === 'debit' ? absDiff : 0,
      credit: missingType === 'credit' ? absDiff : 0,
      currency: group.sample.currency || 'USD',
      createdAt: nowIso,
      memo: `Reconciliation offset for unpaired transaction ${txKey}`,
    };

    batch.set(doc(db, 'ledgerEntries', entryId), offsetEntry);
    fixedCount++;
    totalOffsetAmount = roundCurrency(totalOffsetAmount + absDiff);
  });

  if (fixedCount === 0) {
    return { fixedCount: 0, totalOffsetAmount: 0 };
  }

  if (!isHiddenGhostActor(adminId)) {
    const logId = `LOG-REC-${createUniqueSuffix()}`;
    batch.set(doc(db, 'auditLogs', logId), {
      logId,
      actorId: adminId,
      action: 'RECONCILE_LEDGER_ENTRIES',
      targetId: 'LEDGER',
      timestamp: nowIso,
      metadata: JSON.stringify({ fixedCount, totalOffsetAmount }),
    } as AuditLog);
  }

  try {
    await batch.commit();
    return { fixedCount, totalOffsetAmount };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'ledgerEntries');
  }
}

