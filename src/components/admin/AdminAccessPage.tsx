import React, { useState } from 'react';
import {
  Search,
  X,
  ShieldCheck,
  Ban,
  CheckCircle2,
  Trash2,
  ShieldOff,
  UserCheck,
} from 'lucide-react';
import { UserProfile } from '../../types/index.ts';
import { AdminSharedData } from './adminTypes.ts';

interface AdminAccessPageProps {
  data: AdminSharedData;
  currentUid?: string;
  busyId: string | null;
  onToggleAdmin: (user: UserProfile) => void;
  onToggleAccountStatus: (user: UserProfile) => void;
  onToggleAuthDisabled: (user: UserProfile) => void;
  onOpenDeleteUser: (user: UserProfile) => void;
}

export const AdminAccessPage: React.FC<AdminAccessPageProps> = ({
  data,
  currentUid,
  busyId,
  onToggleAdmin,
  onToggleAccountStatus,
  onToggleAuthDisabled,
  onOpenDeleteUser,
}) => {
  const { users } = data;
  const [subTab, setSubTab] = useState<'admins' | 'all' | 'suspended'>('admins');
  const [search, setSearch] = useState('');

  const adminUsers = users.filter(
    (u) => u.isAdmin === true || u.isadmin === true || u.role === 'admin'
  );
  const suspendedUsers = users.filter((u) => u.accountStatus === 'suspended');
  const activeUsersCount = users.length - suspendedUsers.length;

  const qLower = search.trim().toLowerCase();

  const matchesSearch = (u: UserProfile) => {
    if (!qLower) return true;
    return (
      u.fullName.toLowerCase().includes(qLower) ||
      u.email.toLowerCase().includes(qLower) ||
      u.uid.toLowerCase().includes(qLower)
    );
  };

  const visibleList = (
    subTab === 'admins'
      ? adminUsers
      : subTab === 'suspended'
      ? suspendedUsers
      : users
  ).filter(matchesSearch);

  const nonAdminSearchResults =
    subTab === 'admins' && qLower
      ? users.filter(
          (u) =>
            !(u.isAdmin === true || u.isadmin === true || u.role === 'admin') &&
            matchesSearch(u)
        )
      : [];

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="text-xs text-[#71717A] flex items-center gap-1.5">
            <span>Admin</span>
            <span aria-hidden="true">/</span>
            <span className="text-[#D4D4D8]">Admins &amp; Access</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight mt-0.5">
            Admin Roles &amp; Suspended Accounts
          </h1>
          <p className="text-xs text-[#8E8E93] mt-0.5">
            Grant or remove administrator privileges, suspend accounts, or permanently delete users.
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-3.5 h-3.5 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search user name or email..."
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

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Total Accounts</span>
          <span className="text-lg font-bold font-mono tabular-nums text-white mt-1 block">
            {users.length}
          </span>
          <span className="text-[11px] text-[#71717A] mt-0.5 block">Registered users</span>
        </div>
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Active Users</span>
          <span className="text-lg font-bold font-mono tabular-nums text-[#4ADE80] mt-1 block">
            {activeUsersCount}
          </span>
          <span className="text-[11px] text-[#71717A] mt-0.5 block">Unrestricted access</span>
        </div>
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Active Admins</span>
          <span className="text-lg font-bold font-mono tabular-nums text-white mt-1 block">
            {adminUsers.length}
          </span>
          <span className="text-[11px] text-[#71717A] mt-0.5 block">Console operators</span>
        </div>
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4">
          <span className="text-[11px] text-[#8E8E93] block">Suspended Users</span>
          <span className="text-lg font-bold font-mono tabular-nums text-rose-400 mt-1 block">
            {suspendedUsers.length}
          </span>
          <span className="text-[11px] text-[#71717A] mt-0.5 block">Restricted access</span>
        </div>
      </div>

      {/* Queue Container */}
      <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-1 bg-[#0C0C0E] p-1 rounded-xl border border-[#242428] self-start overflow-x-auto max-w-full">
            {[
              { id: 'admins' as const, label: `Admins (${adminUsers.length})` },
              { id: 'all' as const, label: `All Users (${users.length})` },
              { id: 'suspended' as const, label: `Suspended (${suspendedUsers.length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer whitespace-nowrap shrink-0 ${
                  subTab === tab.id
                    ? 'bg-white text-[#0A0A0B] font-semibold'
                    : 'text-[#8E8E93] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <span className="text-xs text-[#71717A] font-mono tabular-nums">
            Showing {visibleList.length} user{visibleList.length === 1 ? '' : 's'}
          </span>
        </div>

        {visibleList.length === 0 ? (
          <div className="py-12 text-center text-xs text-[#71717A] border border-dashed border-[#242428] rounded-xl space-y-2">
            {subTab === 'admins' && <p>No admin accounts match your search.</p>}
            {subTab === 'all' && <p>No user accounts match your search.</p>}
            {subTab === 'suspended' && <p>No suspended accounts at the moment.</p>}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0E0E10] text-[#8E8E93] text-[11px] border-b border-[#242428]">
                <tr>
                  <th className="py-2.5 px-3 font-medium">User</th>
                  <th className="py-2.5 px-3 font-medium">Role</th>
                  <th className="py-2.5 px-3 font-medium">Account Status</th>
                  <th className="py-2.5 px-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222226]">
                {visibleList.map((u) => {
                  const userIsAdmin = Boolean(
                    u.isAdmin === true || u.isadmin === true || u.role === 'admin'
                  );
                  const isSelf = u.uid === currentUid;
                  return (
                    <tr key={u.uid} className="hover:bg-[#19191D] transition">
                      <td className="py-3 px-3">
                        <span className="font-semibold text-white block">{u.fullName}</span>
                        <span className="text-[11px] text-[#8E8E93] block">{u.email}</span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {userIsAdmin ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#4ADE80]">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            Admin
                          </span>
                        ) : (
                          <span className="text-xs text-[#8E8E93]">User</span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={
                              u.accountStatus === 'suspended'
                                ? 'text-rose-400 font-medium'
                                : 'text-[#4ADE80] font-medium'
                            }
                          >
                            {u.accountStatus === 'suspended' ? 'Suspended' : 'Active'}
                          </span>
                          {u.authDisabled && (
                            <span className="text-[11px] font-medium text-amber-400">
                              · Disabled
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {!isSelf && (
                            <button
                              type="button"
                              disabled={busyId === `admin-${u.uid}`}
                              onClick={() => onToggleAdmin(u)}
                              className={`px-3 py-1.5 rounded-lg border text-[11px] font-medium transition cursor-pointer whitespace-nowrap shrink-0 ${
                                userIsAdmin
                                  ? 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border-amber-500/30'
                                  : 'bg-[#1F1F26] hover:bg-[#2A2A34] text-white border-[#32323C]'
                              }`}
                            >
                              {userIsAdmin ? 'Remove Admin' : 'Make Admin'}
                            </button>
                          )}

                          {!isSelf && (
                            <button
                              type="button"
                              disabled={busyId === `status-${u.uid}`}
                              onClick={() => onToggleAccountStatus(u)}
                              className={`px-3 py-1.5 rounded-lg border text-[11px] font-medium transition inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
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
                              className={`px-3 py-1.5 rounded-lg border text-[11px] font-medium transition inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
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
                              className="px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/30 text-[11px] font-medium transition inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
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

        {nonAdminSearchResults.length > 0 && (
          <div className="pt-4 border-t border-[#222226] space-y-2">
            <h3 className="text-xs font-semibold text-white">
              Promote User to Admin ({nonAdminSearchResults.length})
            </h3>
            <div className="divide-y divide-[#222226] border border-[#222226] rounded-xl bg-[#0E0E10]">
              {nonAdminSearchResults.slice(0, 8).map((u) => (
                <div key={u.uid} className="p-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-xs font-semibold text-white block truncate">{u.fullName}</span>
                    <span className="text-[11px] text-[#8E8E93] block truncate">{u.email}</span>
                  </div>
                  <button
                    type="button"
                    disabled={busyId === `admin-${u.uid}`}
                    onClick={() => onToggleAdmin(u)}
                    className="px-3 py-1.5 rounded-lg bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] text-[11px] font-bold transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Make Admin
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
