import {
  UserProfile,
  Wallet,
  InvestmentPlan,
  Investment,
  Transaction,
  WithdrawalRequest,
  LedgerEntry,
  AuditLog,
  ReferralRecord,
  ReferralCommission,
} from '../../types/index.ts';

export type AdminPageId =
  | 'overview'
  | 'deposits'
  | 'withdrawals'
  | 'wallets'
  | 'settlements'
  | 'users'
  | 'referrals'
  | 'plans'
  | 'ledger'
  | 'access';

export const ADMIN_PAGE_IDS: AdminPageId[] = [
  'overview',
  'deposits',
  'withdrawals',
  'wallets',
  'settlements',
  'users',
  'referrals',
  'plans',
  'ledger',
  'access',
];

export function parseAdminPageFromPath(pathname: string): AdminPageId | null {
  if (!pathname.startsWith('/admin')) return null;
  const sub = pathname.replace(/^\/admin\/?/, '').split('/')[0]?.toLowerCase() || 'overview';
  if (ADMIN_PAGE_IDS.includes(sub as AdminPageId)) {
    return sub as AdminPageId;
  }
  return 'overview';
}

export interface AdminSharedData {
  users: UserProfile[];
  userMap: Record<string, UserProfile>;
  wallets: Record<string, Wallet>;
  depositTransactions: Transaction[];
  withdrawals: WithdrawalRequest[];
  allInvestments: Investment[];
  plans: InvestmentPlan[];
  ledgerEntries: LedgerEntry[];
  auditLogs: AuditLog[];
  referrals: ReferralRecord[];
  referralCommissions: ReferralCommission[];
}
