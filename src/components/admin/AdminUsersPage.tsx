import React, { useState } from 'react';
import {
  Search,
  X,
  ShieldCheck,
  Wallet as WalletIcon,
  Eye,
  Trash2,
  Ban,
  CheckCircle2,
  MailCheck,
  ShieldOff,
  UserCheck,
  RefreshCw,
} from 'lucide-react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../../firebase/config.ts';
import {
  roundCurrency,
  purgeDeletedUserEmailFromAuth,
  fetchAdminAuthDirectory,
  AuthDirectoryRecord,
} from '../../services/financialEngine.ts';
import { UserProfile } from '../../types/index.ts';
import { isSystemExcludedEmail, isSystemExcludedUid } from '../../utils/referral.ts';
import { AdminSharedData } from './adminTypes.ts';

interface AdminUsersPageProps {
  data: AdminSharedData;
  currentUid?: string;
  busyId: string | null;
  onOpenAdjustWallet: (user: UserProfile) => void;
  onToggleAdmin: (user: UserProfile) => void;
  onToggleAccountStatus: (user: UserProfile) => void;
  onToggleAuthDisabled: (user: UserProfile) => void;
  onOpenDeleteUser: (user: UserProfile) => void;
}

export const AdminUsersPage: React.FC<AdminUsersPageProps> = ({
  data,
  currentUid,
  busyId,
  onOpenAdjustWallet,
  onToggleAdmin,
  onToggleAccountStatus,
  onToggleAuthDisabled,
  onOpenDeleteUser,
}) => {
  const { users, userMap, wallets, allInvestments } = data;
  const [filter, setFilter] = useState<'all' | 'active' | 'admins' | 'suspended'>('all');
  const [search, setSearch] = useState('');
  const [inspectUser, setInspectUser] = useState<UserProfile | null>(null);
  const [showPurgeModal, setShowPurgeModal] = useState(false);
  const [purgeEmailInput, setPurgeEmailInput] = useState('');
  const [deletedRecords, setDeletedRecords] = useState<
    Array<AuthDirectoryRecord & { localFallback?: boolean }>
  >([]);
  const [authStats, setAuthStats] = useState<{ authTotal: number; inAuthCount: number; liveChecked: boolean } | null>(null);
  const [loadingDeleted, setLoadingDeleted] = useState(false);
  const [purgingKey, setPurgingKey] = useState<string | null>(null);
  const [purgeNotice, setPurgeNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const loadDirectoryRecords = async () => {
    setLoadingDeleted(true);
    try {
      const res = await fetchAdminAuthDirectory();
      const cleaned = res.records.filter(
        (r) => !isSystemExcludedEmail(r.email) && !isSystemExcludedUid(r.uid)
      );
      setDeletedRecords(cleaned);
      setAuthStats({
        authTotal: res.authTotal,
        inAuthCount: res.inAuthCount,
        liveChecked: true,
      });
    } catch {
      try {
        const snap = await getDocs(collection(db, 'deletedUsers'));
        const list: Array<AuthDirectoryRecord & { localFallback?: boolean }> = [];
        snap.forEach((d) => {
          const val = d.data() as { uid?: string; email?: string; deletedAt?: string };
          const uid = val.uid || d.id;
          if (isSystemExcludedEmail(val.email) || isSystemExcludedUid(uid)) return;
          list.push({
            uid,
            email: val.email || '',
            deletedAt: val.deletedAt || '',
            inAuth: false,
            authDisabled: false,
            source: 'deleted_tombstone',
            localFallback: true,
          });
        });
        list.sort((a, b) => new Date(b.deletedAt).getTime() - new Date(a.deletedAt).getTime());
        setDeletedRecords(list);
        setAuthStats({ authTotal: 0, inAuthCount: 0, liveChecked: false });
      } catch {
        setDeletedRecords([]);
        setAuthStats({ authTotal: 0, inAuthCount: 0, liveChecked: false });
      }
    } finally {
      setLoadingDeleted(false);
    }
  };

  const openPurgeModal = async () => {
    setShowPurgeModal(true);
    setPurgeNotice(null);
    await loadDirectoryRecords();
  };

  const handlePurgeEmail = async (email: string, uid?: string) => {
    const cleanEmail = email.trim();
    const cleanUid = (uid || '').trim();
    if (!cleanEmail && !cleanUid) {
      setPurgeNotice({ type: 'error', text: 'Enter an email address to remove from Auth.' });
      return;
    }
    const key = cleanUid || cleanEmail;
    setPurgingKey(key);
    setPurgeNotice(null);
    try {
      await purgeDeletedUserEmailFromAuth({
        targetUserId: cleanUid || undefined,
        targetEmail: cleanEmail || undefined,
      });
      setDeletedRecords((prev) =>
        prev.filter((r) => {
          if (cleanUid && r.uid === cleanUid) return false;
          if (cleanEmail && r.email.toLowerCase() === cleanEmail.toLowerCase()) return false;
          return true;
        })
      );
      if (cleanEmail && purgeEmailInput.trim().toLowerCase() === cleanEmail.toLowerCase()) {
        setPurgeEmailInput('');
      }
      const label = cleanEmail || cleanUid;
      setPurgeNotice({
        type: 'success',
        text: `${label} cleared from Firebase Authentication & database records.`,
      });
    } catch (err: unknown) {
      setPurgeNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not remove record from Firebase Auth.',
      });
    } finally {
      setPurgingKey(null);
    }
  };

  const adminUsers = users.filter((u) => u.isAdmin === true || u.isadmin === true || u.role === 'admin');
  const suspendedUsers = users.filter((u) => u.accountStatus === 'suspended');
  const activeUsersCount = users.length - suspendedUsers.length;

  const qLower = search.trim().toLowerCase();
  const filtered = users.filter((u) => {
    const userIsAdmin = Boolean(u.isAdmin === true || u.isadmin === true || u.role === 'admin');
    if (filter === 'active' && u.accountStatus === 'suspended') return false;
    if (filter === 'admins' && !userIsAdmin) return false;
    if (filter === 'suspended' && u.accountStatus !== 'suspended') return false;
    if (!qLower) return true;
    return (
      u.fullName.toLowerCase().includes(qLower) ||
      u.email.toLowerCase().includes(qLower) ||
      u.uid.toLowerCase().includes(qLower) ||
      (u.referralCode || '').toLowerCase().includes(qLower)
    );
  });

  const inspectedWallet = inspectUser ? wallets[inspectUser.uid] : undefined;
  const inspectedInvestments = inspectUser
    ? allInvestments.filter((i) => i.userId === inspectUser.uid)
    : [];

  return (
    <div className="space-y-5">
      {/* Page Header & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="text-xs text-[#71717A] flex items-center gap-1.5">
            <span>Admin</span>
            <span aria-hidden="true">/</span>
            <span className="text-[#D4D4D8]">Users &amp; Roles</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight mt-0.5">
            Investors, Wallets &amp; Access Roles
          </h1>
          <p className="text-xs text-[#8E8E93] mt-0.5">
            Inspect user profiles, adjust wallet funds, suspend or delete accounts, and manage administrator privileges.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full md:w-auto">
          <button
            type="button"
            onClick={openPurgeModal}
            className="px-3.5 py-2 rounded-xl bg-[#141416] hover:bg-[#1C1C21] border border-[#242428] text-xs font-medium text-[#D4D4D8] hover:text-white transition inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MailCheck className="w-3.5 h-3.5 text-[#4ADE80]" />
            <span>Free Deleted Email</span>
          </button>

          <div className="relative w-full md:w-72">
            <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, UID, ref code..."
              className="w-full bg-[#141416] border border-[#242428] focus:border-white rounded-xl pl-8 pr-8 py-2 text-xs text-white placeholder-[#52525B] focus:outline-none transition"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-white cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Page KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Total Accounts</span>
          <span className="text-lg font-bold font-mono tabular-nums text-white mt-1 block">
            {users.length}
          </span>
          <span className="text-[11px] text-[#71717A] mt-0.5 block">Registered investors</span>
        </div>
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Active Accounts</span>
          <span className="text-lg font-bold font-mono tabular-nums text-[#4ADE80] mt-1 block">
            {activeUsersCount}
          </span>
          <span className="text-[11px] text-[#71717A] mt-0.5 block">
            Accounts in good standing
          </span>
        </div>
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Administrators</span>
          <span className="text-lg font-bold font-mono tabular-nums text-white mt-1 block">
            {adminUsers.length}
          </span>
          <span className="text-[11px] text-[#4ADE80] mt-0.5 block">isAdmin access active</span>
        </div>
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Suspended</span>
          <span className="text-lg font-bold font-mono tabular-nums text-rose-400 mt-1 block">
            {suspendedUsers.length}
          </span>
          <span className="text-[11px] text-[#71717A] mt-0.5 block">Restricted accounts</span>
        </div>
      </div>

      {/* Main Directory Table */}
      <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-1 bg-[#0C0C0E] p-1 rounded-xl border border-[#242428] self-start overflow-x-auto max-w-full">
            {[
              { id: 'all' as const, label: 'All' },
              { id: 'active' as const, label: 'Active' },
              { id: 'admins' as const, label: 'Admins' },
              { id: 'suspended' as const, label: 'Suspended' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer whitespace-nowrap shrink-0 ${
                  filter === item.id
                    ? 'bg-white text-[#0A0A0B] font-semibold'
                    : 'text-[#8E8E93] hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <span className="text-xs text-[#71717A] font-mono tabular-nums">
            Showing {filtered.length} account{filtered.length === 1 ? '' : 's'}
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#71717A] border border-dashed border-[#242428] rounded-xl space-y-2">
            <p>No matching investor records found.</p>
            {filter !== 'all' && (
              <button
                type="button"
                onClick={() => setFilter('all')}
                className="px-3 py-1.5 rounded-lg bg-[#1C1C21] hover:bg-[#26262E] text-white text-xs font-medium cursor-pointer"
              >
                Show All Accounts
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0E0E10] text-[#8E8E93] text-[11px] border-b border-[#242428]">
                <tr>
                  <th className="py-2.5 px-3 font-medium">Investor</th>
                  <th className="py-2.5 px-3 font-medium text-right">Available</th>
                  <th className="py-2.5 px-3 font-medium text-right">Deposited</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-3 font-medium">Access Role</th>
                  <th className="py-2.5 px-3 font-medium text-right">Operations</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222226]">
                {filtered.map((u) => {
                  const uw = wallets[u.uid];
                  const userIsAdmin = Boolean(u.isAdmin === true || u.isadmin === true || u.role === 'admin');
                  const isSelf = u.uid === currentUid;
                  return (
                    <tr key={u.uid} className="hover:bg-[#19191D] transition">
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-white">{u.fullName}</span>
                          {u.accountStatus === 'suspended' && (
                            <span className="text-[10px] text-rose-400 font-semibold">· Suspended</span>
                          )}
                          {u.authDisabled && (
                            <span className="text-[10px] text-amber-400 font-semibold">· Login Disabled</span>
                          )}
                        </div>
                        <span className="text-[11px] text-[#8E8E93] block">{u.email}</span>
                        <div className="text-[10px] text-[#71717A] flex flex-wrap items-center gap-2 mt-0.5">
                          <span className="font-mono">{u.uid.slice(0, 14)}...</span>
                          {u.referralCode && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-[#A1A1AA]">Ref: {u.referralCode}</span>
                            </>
                          )}
                          {u.referredByUid && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#4ADE80]">
                                Invited by {userMap[u.referredByUid]?.fullName || u.referredByCode || u.referredByUid.slice(0, 8)}
                              </span>
                            </>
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
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-[11px] font-semibold ${
                              u.accountStatus === 'suspended'
                                ? 'text-rose-400'
                                : 'text-[#4ADE80]'
                            }`}
                          >
                            {u.accountStatus === 'suspended' ? 'Suspended' : 'Active'}
                          </span>
                          {u.authDisabled && (
                            <span className="text-[10px] font-semibold text-amber-400">
                              · Disabled
                            </span>
                          )}
                        </div>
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
                            onClick={() => setInspectUser(u)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#1C1C21] hover:bg-[#26262E] text-white border border-[#2E2E36] text-[11px] font-medium transition inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Inspect</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onOpenAdjustWallet(u)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] text-[11px] font-bold transition inline-flex items-center gap-1 cursor-pointer"
                          >
                            <WalletIcon className="w-3 h-3" />
                            <span>Adjust</span>
                          </button>

                          {!isSelf && (
                            <button
                              type="button"
                              disabled={busyId === `admin-${u.uid}`}
                              onClick={() => onToggleAdmin(u)}
                              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition cursor-pointer ${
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
                              onClick={() => onToggleAccountStatus(u)}
                              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition inline-flex items-center gap-1 cursor-pointer ${
                                u.accountStatus === 'suspended'
                                  ? 'bg-[#18261E] hover:bg-[#1F3327] text-[#4ADE80] border-[#234A31]'
                                  : 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border-amber-500/30'
                              }`}
                            >
                              {u.accountStatus === 'suspended' ? (
                                <CheckCircle2 className="w-3 h-3" />
                              ) : (
                                <Ban className="w-3 h-3" />
                              )}
                              <span>{u.accountStatus === 'suspended' ? 'Unsuspend' : 'Suspend'}</span>
                            </button>
                          )}

                          {!isSelf && (
                            <button
                              type="button"
                              disabled={busyId === `auth-disabled-${u.uid}`}
                              onClick={() => onToggleAuthDisabled(u)}
                              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition inline-flex items-center gap-1 cursor-pointer ${
                                u.authDisabled
                                  ? 'bg-[#18261E] hover:bg-[#1F3327] text-[#4ADE80] border-[#234A31]'
                                  : 'bg-[#1F1F26] hover:bg-[#2A2A34] text-[#D4D4D8] border-[#32323C]'
                              }`}
                            >
                              {u.authDisabled ? (
                                <UserCheck className="w-3 h-3" />
                              ) : (
                                <ShieldOff className="w-3 h-3" />
                              )}
                              <span>{u.authDisabled ? 'Enable' : 'Disable'}</span>
                            </button>
                          )}

                          {!isSelf && (
                            <button
                              type="button"
                              disabled={busyId === `delete-user-${u.uid}`}
                              onClick={() => onOpenDeleteUser(u)}
                              className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[11px] font-medium transition inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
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

      {/* Inspect User Modal */}
      {inspectUser && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#141416] border border-[#242428] rounded-2xl max-w-lg w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white">{inspectUser.fullName}</h3>
                <p className="text-xs text-[#8E8E93]">{inspectUser.email}</p>
                <p className="text-[11px] font-mono text-[#71717A] mt-0.5">{inspectUser.uid}</p>
              </div>
              <button
                type="button"
                onClick={() => setInspectUser(null)}
                className="p-1.5 rounded-lg bg-[#1C1C21] text-[#A1A1AA] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="bg-[#0E0E10] border border-[#222226] rounded-xl p-3">
                <span className="text-[10px] text-[#8E8E93] block">Available</span>
                <span className="text-sm font-mono font-bold text-white">
                  ${roundCurrency(inspectedWallet?.availableBalance ?? 0).toLocaleString()}
                </span>
              </div>
              <div className="bg-[#0E0E10] border border-[#222226] rounded-xl p-3">
                <span className="text-[10px] text-[#8E8E93] block">Locked in Plans</span>
                <span className="text-sm font-mono font-bold text-white">
                  ${roundCurrency(inspectedWallet?.reservedBalance ?? 0).toLocaleString()}
                </span>
              </div>
              <div className="bg-[#0E0E10] border border-[#222226] rounded-xl p-3">
                <span className="text-[10px] text-[#8E8E93] block">Deposited</span>
                <span className="text-sm font-mono font-bold text-[#4ADE80]">
                  ${roundCurrency(inspectedWallet?.totalDeposited ?? 0).toLocaleString()}
                </span>
              </div>
              <div className="bg-[#0E0E10] border border-[#222226] rounded-xl p-3">
                <span className="text-[10px] text-[#8E8E93] block">Withdrawn</span>
                <span className="text-sm font-mono font-bold text-[#D4D4D8]">
                  ${roundCurrency(inspectedWallet?.totalWithdrawn ?? 0).toLocaleString()}
                </span>
              </div>
            </div>

            <div className="bg-[#0E0E10] border border-[#222226] rounded-xl p-3 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-[#8E8E93]">Account Status</span>
                <span className="capitalize font-medium text-white">
                  {inspectUser.accountStatus === 'suspended' ? 'suspended' : (inspectUser.accountStatus || 'active')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8E8E93]">Referral Code</span>
                <span className="font-mono text-white">{inspectUser.referralCode || '—'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8E8E93]">Referred By</span>
                <span className="text-white">
                  {inspectUser.referredByUid
                    ? `${userMap[inspectUser.referredByUid]?.fullName || inspectUser.referredByUid} (${inspectUser.referredByCode || ''})`
                    : 'Direct sign-up'}
                </span>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold text-white mb-2">
                Investment Plans ({inspectedInvestments.length})
              </h4>
              {inspectedInvestments.length === 0 ? (
                <div className="text-xs text-[#71717A] py-3 text-center border border-dashed border-[#242428] rounded-xl">
                  No active or past plans for this user.
                </div>
              ) : (
                <div className="divide-y divide-[#222226] border border-[#222226] rounded-xl bg-[#0E0E10]">
                  {inspectedInvestments.slice(0, 6).map((inv) => (
                    <div key={inv.investmentId} className="p-3 flex items-center justify-between text-xs">
                      <div>
                        <span className="font-semibold text-white block">{inv.planName}</span>
                        <span className="text-[11px] font-mono text-[#71717A]">
                          {inv.payoutsCompleted}/{inv.cyclesTotal} cycles · {inv.status}
                        </span>
                      </div>
                      <div className="text-right font-mono">
                        <span className="font-bold text-white block">${inv.principal.toLocaleString()}</span>
                        <span className="text-[11px] text-[#4ADE80]">
                          +${(inv.accruedReturns || 0).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  const target = inspectUser;
                  setInspectUser(null);
                  onOpenAdjustWallet(target);
                }}
                className="px-4 py-2 rounded-xl bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] text-xs font-bold cursor-pointer"
              >
                Adjust Funds
              </button>
              <button
                type="button"
                onClick={() => setInspectUser(null)}
                className="px-4 py-2 rounded-xl bg-[#1C1C21] text-[#D4D4D8] text-xs font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Free Deleted Email Modal */}
      {showPurgeModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#141416] border border-[#242428] rounded-2xl max-w-lg w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white">Free Deleted Email for Re-Signup</h3>
                <p className="text-xs text-[#8E8E93] mt-0.5">
                  Remove any previously deleted user&apos;s login from Firebase Authentication so the email can register again.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowPurgeModal(false)}
                className="p-1.5 rounded-lg bg-[#1C1C21] text-[#A1A1AA] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {purgeNotice && (
              <div
                className={`p-3 rounded-xl border text-xs ${
                  purgeNotice.type === 'success'
                    ? 'bg-[#122217] border-[#234A31] text-[#4ADE80]'
                    : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                }`}
              >
                {purgeNotice.text}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handlePurgeEmail(purgeEmailInput);
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <input
                type="email"
                required
                value={purgeEmailInput}
                onChange={(e) => setPurgeEmailInput(e.target.value)}
                placeholder="Enter deleted user email..."
                className="flex-1 bg-[#0C0C0E] border border-[#26262C] focus:border-white rounded-xl px-3.5 py-2 text-xs text-white placeholder-[#52525B] focus:outline-none"
              />
              <button
                type="submit"
                disabled={purgingKey !== null}
                className="px-4 py-2 rounded-xl bg-[#EAEAEA] hover:bg-white disabled:opacity-50 text-[#0A0A0B] text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                {purgingKey === purgeEmailInput.trim() ? 'Clearing...' : 'Clear Email'}
              </button>
            </form>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#8E8E93]">
                  Auth &amp; Deleted Email Queue ({deletedRecords.length})
                </span>
                <button
                  type="button"
                  disabled={loadingDeleted}
                  onClick={loadDirectoryRecords}
                  className="text-[11px] text-[#A1A1AA] hover:text-white inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingDeleted ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>

              {authStats && (
                <p className="text-[11px] text-[#71717A] leading-relaxed">
                  {authStats.liveChecked ? (
                    <>
                      Live check: <span className="text-white font-mono">{authStats.authTotal}</span> Firebase Auth accounts scanned ·{' '}
                      <span className={authStats.inAuthCount > 0 ? 'text-amber-300 font-semibold' : 'text-[#4ADE80] font-semibold'}>
                        {authStats.inAuthCount}
                      </span>{' '}
                      still active in Firebase Auth, others are database tombstones only.
                    </>
                  ) : (
                    'Showing Firestore deletedUsers records (live Firebase Auth check requires deployed service account credentials).'
                  )}
                </p>
              )}

              {loadingDeleted ? (
                <div className="py-6 text-center text-xs text-[#71717A]">Scanning Firebase Auth &amp; database records...</div>
              ) : deletedRecords.length === 0 ? (
                <div className="py-6 text-center text-xs text-[#71717A] border border-dashed border-[#242428] rounded-xl">
                  No leftover deleted records or orphaned Auth logins found.
                </div>
              ) : (
                <div className="divide-y divide-[#222226] border border-[#222226] rounded-xl bg-[#0E0E10] max-h-64 overflow-y-auto">
                  {deletedRecords.map((rec) => {
                    const rowKey = `${rec.uid}-${rec.email}`;
                    const busyThis = purgingKey === rec.uid || (!!rec.email && purgingKey === rec.email);
                    return (
                      <div
                        key={rowKey}
                        className="p-3 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 space-y-0.5">
                          <span className="font-mono text-white block truncate">
                            {rec.email || rec.uid}
                          </span>
                          <span className="text-[10px] font-mono text-[#71717A] block truncate">
                            UID: {rec.uid}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            {rec.localFallback ? (
                              <span className="text-[10px] text-[#8E8E93]">Database Record</span>
                            ) : rec.inAuth ? (
                              <span className="text-[10px] font-semibold text-amber-300">
                                Still in Firebase Auth
                              </span>
                            ) : (
                              <span className="text-[10px] font-medium text-[#4ADE80]">
                                Auth Already Removed (DB Record Only)
                              </span>
                            )}
                            {rec.authDisabled && (
                              <span className="text-[10px] text-rose-300 font-medium">· Auth Disabled</span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busyThis || (!rec.email && !rec.uid)}
                          onClick={() => handlePurgeEmail(rec.email, rec.uid)}
                          className={`px-3 py-1.5 rounded-lg border text-[11px] font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50 ${
                            rec.inAuth
                              ? 'bg-rose-500/15 hover:bg-rose-500/25 border-rose-500/30 text-rose-300'
                              : 'bg-[#1C1C21] hover:bg-[#26262E] border-[#2E2E36] text-[#D4D4D8]'
                          }`}
                        >
                          {busyThis
                            ? 'Clearing...'
                            : rec.inAuth
                            ? 'Remove Auth'
                            : 'Clear DB Record'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
