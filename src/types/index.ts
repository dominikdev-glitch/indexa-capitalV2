export type UserRole = 'investor' | 'admin';
export type AccountStatus = 'active' | 'suspended' | 'pending';
export type KYCStatus = 'unverified' | 'pending' | 'verified' | 'rejected';

export interface UserPinConfig {
  enabled: boolean;
  hash: string;
  salt: string;
  autoLockMinutes: number;
  updatedAt: string;
}

export interface UserProfile {
  uid: string;
  docId?: string;
  fullName: string;
  email: string;
  role: UserRole;
  isAdmin?: boolean;
  isadmin?: boolean;
  accountStatus: AccountStatus;
  authDisabled?: boolean;
  kycStatus: KYCStatus;
  createdAt: string;
  updatedAt?: string;
  avatar?: string;
  kycSubmittedAt?: string;
  kycNotes?: string;
  investorTier?: 'standard' | 'qualified' | 'institutional';
  companyName?: string;
  referralCode?: string;
  referredByCode?: string;
  referredByUid?: string;
  referredTier2Uid?: string;
  referredTier3Uid?: string;
  pinConfig?: UserPinConfig;
  defaultPayoutRail?: string;
}

export interface Wallet {
  userId: string;
  currency: string; // 'USD'
  availableBalance: number;
  reservedBalance: number;
  totalDeposited: number;
  totalWithdrawn: number;
  updatedAt: string;
  lastSettledInvestmentId?: string;
}

export type PlanRiskLevel = 'low' | 'moderate' | 'institutional_grade' | 'high';
export type CalculationMethod = 'daily_fixed_roi' | 'simple' | 'compound';
export type PayoutFrequency = 'daily' | 'hourly' | 'term_end' | '24_hours';
export type PlanStatus = 'active' | 'paused' | 'archived';

export interface MiningMachine {
  id: string;
  name: string;
  crypto: string;
  hashrate: string;
  powerConsumption: string;
  leaseCost: number;
  dailyYieldEstimate: number;
  contractDurationDays: number;
  status: 'available' | 'leased_active' | 'maintenance';
  efficiency: string;
}

export interface TradingBotStrategy {
  id: string;
  name: string;
  type: 'arbitrage' | 'statistical_arbitrage' | 'triangular_arbitrage' | 'market_making';
  winRate: number;
  dailyAverageReturn: number;
  activePairs: string[];
  executionSpeed: string;
  minCapital: number;
  riskRating: 'Low' | 'Medium';
}

export interface SmartPortfolio {
  id: string;
  name: string;
  category: 'Crypto Titans' | 'AI & Robotics' | 'Energy Supercycle' | 'Quantum FinTech';
  expectedAnnualReturn: string;
  minInvestment: number;
  riskProfile: 'Balanced' | 'Growth' | 'Aggressive';
  holdings: { symbol: string; allocationPercent: number; name: string }[];
  description: string;
}

export interface MarketAsset {
  symbol: string;
  name: string;
  type: 'crypto' | 'forex' | 'stock' | 'commodity';
  price: number;
  change24h: number;
  high24h: number;
  low24h: number;
}

export interface InvestmentPlan {
  planId: string;
  name: string; // "LITE PLAN", "STANDARD PLAN", "PRO PLAN", "VIP PLAN"
  description: string;
  minimumAmount: number;
  maximumAmount: number; // or large number for Unlimited
  isUnlimitedMax?: boolean;
  durationDays: number; // 10, 20, 30, 40
  cyclesTotal: number; // 10, 20, 30, 40 times paid
  dailyRate: number; // 5%
  rate: number; // Total ROI or daily rate
  totalRoiPercent: number; // 50%, 100%, 150%, 200%
  calculationMethod: CalculationMethod;
  payoutFrequency: PayoutFrequency;
  earlyWithdrawalAllowed: boolean;
  earlyWithdrawalPenaltyPercent?: number;
  riskLevel: PlanRiskLevel;
  status: PlanStatus;
  assetClass: string;
  tagline: string;
}

export type InvestmentStatus = 'pending' | 'active' | 'matured' | 'cancelled' | 'under_review';

export interface Investment {
  investmentId: string;
  userId: string;
  planId: string;
  planName: string;
  principal: number;
  dailyRate: number; // 5%
  dailyProfit: number; // principal * 0.05
  rateSnapshot: number;
  durationDays: number;
  cyclesTotal: number; // 10, 20, 30, 40
  payoutsCompleted: number; // count of daily 5% payouts credited
  expectedReturn: number; // Total profit
  totalMaturityPayout: number; // principal + expectedReturn
  accruedReturns: number; // sum of daily payouts so far
  startDate: string;
  maturityDate: string;
  lastPayoutDate?: string;
  nextPayoutDate?: string;
  startAt?: unknown;
  nextPayoutAt?: unknown;
  status: InvestmentStatus;
  createdAt: string;
  settledAt?: string;
  settlementReference?: string;
  idempotencyKey?: string;
  assetClass?: string;
  updatedAt?: string;
}

export type TransactionType =
  | 'deposit'
  | 'withdrawal'
  | 'investment_lock'
  | 'daily_roi_payout'
  | 'maturity_payout'
  | 'referral_commission'
  | 'fee';
export type TransactionStatus = 'pending' | 'completed' | 'failed' | 'rejected';

export interface Transaction {
  transactionId: string;
  userId: string;
  type: TransactionType;
  amount: number;
  currency: string;
  status: TransactionStatus;
  reference: string;
  description: string;
  createdAt: string;
  completedAt?: string;
  cryptoCurrency?: string;
  cryptoNetwork?: string;
  cryptoAddress?: string;
  txHash?: string;
  proofNote?: string;
  customRoute?: boolean;
  userName?: string;
  userEmail?: string;
}

export type EntryType = 'debit' | 'credit';

export interface LedgerEntry {
  entryId: string;
  accountId: string;
  transactionId: string;
  entryType: EntryType;
  debit: number;
  credit: number;
  currency: string;
  createdAt: string;
  memo: string;
}

export type WithdrawalStatus = 'pending' | 'approved' | 'rejected' | 'processing';

export interface WithdrawalRequest {
  requestId: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  amount: number;
  currency: string;
  cryptoCurrency?: string;
  cryptoNetwork?: string;
  destination: string; // Crypto wallet address
  status: WithdrawalStatus;
  requestedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  rejectionReason?: string;
  payoutReference?: string;
  payoutTxHash?: string;
}

export interface AuditLog {
  logId: string;
  actorId: string;
  actorEmail?: string;
  action: string;
  targetId: string;
  timestamp: string;
  metadata: string;
  ipAddress?: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: 'deposit' | 'investment' | 'withdrawal' | 'maturity' | 'security' | 'system';
  read: boolean;
  createdAt: string;
  actionUrl?: string;
}

export interface CryptoWalletInfo {
  id: string;
  currency: string;
  name: string;
  symbol: string;
  network: string;
  address: string;
  minDepositUsd: number;
  confirmationsNeeded: number;
  color: string;
  customRoute?: boolean;
}

export interface ReferralCodeRecord {
  code: string;
  ownerUid: string;
  uplineUid?: string;
  uplineTier2Uid?: string;
  createdAt: string;
}

export interface ReferralRecord {
  referralId: string;
  referrerUid: string;
  referrerCode: string;
  referredUserId: string;
  referredPartnerCode: string;
  referredName: string;
  referredMaskedEmail: string;
  tier: 1 | 2 | 3;
  commissionRate: number;
  referralCodeUsed: string;
  status: 'registered' | 'active';
  activeAllocationsCount: number;
  totalDepositedVolume: number;
  totalInvestedVolume: number;
  commissionEarned: number;
  createdAt: string;
  updatedAt: string;
}

export interface ReferralCommission {
  commissionId: string;
  referrerUid: string;
  referredUserId: string;
  referredName: string;
  tier: 1 | 2 | 3;
  ratePercent: number;
  sourceType: 'deposit' | 'investment';
  sourceId: string;
  sourceAmount: number;
  commissionAmount: number;
  status: 'pending' | 'credited';
  createdAt: string;
  creditedAt?: string;
  creditedBy?: string;
}
