import React, { useState } from 'react';
import {
  User,
  ShieldCheck,
  Mail,
  Calendar,
  Wallet,
  Lock,
  LogOut,
  Copy,
  Check,
  ArrowUpRight,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

interface ProfileViewProps {
  onOpenSecurity: () => void;
  setActiveTab?: (tab: string) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({ onOpenSecurity, setActiveTab }) => {
  const { userProfile, wallet, isAdmin, logout } = useAuth();
  const [copiedId, setCopiedId] = useState(false);

  const handleCopyId = () => {
    if (userProfile?.uid) {
      navigator.clipboard.writeText(userProfile.uid);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    }
  };

  const availableBalance = wallet?.availableBalance ?? 0;
  const totalDeposited = wallet?.totalDeposited ?? 0;
  const totalWithdrawn = wallet?.totalWithdrawn ?? 0;

  const joinDate = userProfile?.createdAt
    ? new Date(userProfile.createdAt).toLocaleDateString('en-US', {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })
    : 'November 2026';

  return (
    <div className="h-full flex flex-col overflow-y-auto gap-4 animate-in fade-in duration-200 pb-6 max-w-4xl mx-auto w-full text-[#F4F4F5]">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-normal text-white tracking-tight">
            Profile
          </h1>
          <p className="text-xs sm:text-sm text-[#8E8E93] mt-1">
            Personal account details and settings
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            onClick={onOpenSecurity}
            className="text-xs bg-[#1C1C1F] hover:bg-[#27272B] text-white border border-[#2E2E34] px-4 py-2 rounded-xl transition flex items-center gap-2 font-medium cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5 text-[#A1A1AA]" />
            <span>Security & Password</span>
          </button>
        </div>
      </div>

      {/* User Primary Identity Card */}
      <div className="bg-[#141416] border border-[#242428] rounded-3xl p-5 sm:p-6 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-[#1C1C1F] border border-[#2E2E34] flex items-center justify-center text-white text-2xl font-serif shrink-0 shadow-inner">
              {userProfile?.fullName?.[0]?.toUpperCase() || userProfile?.email?.[0]?.toUpperCase() || 'U'}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-serif text-xl sm:text-2xl font-normal text-white">
                  {userProfile?.fullName || 'Account Member'}
                </h2>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#4ADE80] bg-[#0E2417] border border-[#173E27] px-2.5 py-0.5 rounded-full">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80]" />
                  Active
                </span>
              </div>
              <p className="text-xs text-[#8E8E93] mt-1">
                {userProfile?.email || 'No email registered'}
              </p>
            </div>
          </div>

          {/* Account ID / Reference */}
          <div className="bg-[#101012] border border-[#222226] p-3 rounded-2xl flex items-center justify-between sm:justify-end gap-3">
            <div className="text-left sm:text-right">
              <span className="text-[10px] text-[#71717A] uppercase font-semibold block">Member ID</span>
              <span className="font-mono text-xs text-white">
                {userProfile?.uid ? `${userProfile.uid.slice(0, 12)}...` : 'ID-84920'}
              </span>
            </div>
            <button
              onClick={handleCopyId}
              className="p-2 rounded-xl bg-[#1C1C1F] hover:bg-[#27272B] text-white border border-[#2E2E34] transition cursor-pointer"
              title="Copy Member ID"
            >
              {copiedId ? (
                <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-[#8E8E93]" />
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Real Account Balances */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4 shadow-md">
          <span className="text-xs text-[#8E8E93] block font-medium">Available Balance</span>
          <span className="font-serif text-2xl text-white font-normal tabular-nums mt-1 block">
            ${availableBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[11px] text-[#71717A] mt-1 block">Ready to withdraw or invest</span>
        </div>

        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4 shadow-md">
          <span className="text-xs text-[#8E8E93] block font-medium">Total Deposited</span>
          <span className="font-serif text-2xl text-white font-normal tabular-nums mt-1 block">
            ${totalDeposited.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[11px] text-[#71717A] mt-1 block">Lifetime inbound funds</span>
        </div>

        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4 shadow-md">
          <span className="text-xs text-[#8E8E93] block font-medium">Total Withdrawn</span>
          <span className="font-serif text-2xl text-white font-normal tabular-nums mt-1 block">
            ${totalWithdrawn.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[11px] text-[#71717A] mt-1 block">Transferred to external wallet</span>
        </div>
      </div>

      {/* Account Information Details */}
      <div className="bg-[#141416] border border-[#242428] rounded-3xl p-5 sm:p-6 shadow-xl space-y-4">
        <h3 className="text-sm font-semibold text-white tracking-wide">
          Account Details
        </h3>

        <div className="divide-y divide-[#1F1F24] text-xs">
          <div className="py-3 flex justify-between items-center">
            <span className="text-[#8E8E93]">Full Name</span>
            <span className="font-medium text-white">{userProfile?.fullName || 'Not provided'}</span>
          </div>

          <div className="py-3 flex justify-between items-center">
            <span className="text-[#8E8E93]">Email Address</span>
            <span className="font-medium text-white">{userProfile?.email || 'Not provided'}</span>
          </div>

          <div className="py-3 flex justify-between items-center">
            <span className="text-[#8E8E93]">Member Since</span>
            <span className="font-medium text-white">{joinDate}</span>
          </div>

          <div className="py-3 flex justify-between items-center">
            <span className="text-[#8E8E93]">Base Currency</span>
            <span className="font-medium text-white">USD ($)</span>
          </div>

          <div className="py-3 flex justify-between items-center">
            <span className="text-[#8E8E93]">Account Security</span>
            <span className="inline-flex items-center gap-1.5 text-[#4ADE80] font-medium">
              <ShieldCheck className="w-4 h-4" />
              <span>Protected</span>
            </span>
          </div>
        </div>
      </div>

      {/* Sign Out and Admin Options */}
      <div className="bg-[#141416] border border-[#242428] rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-md">
        <div className="text-left w-full sm:w-auto">
          <span className="text-xs font-semibold text-white block">Session Management</span>
          <span className="text-[11px] text-[#8E8E93]">Log out of your current session on this device</span>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
          {isAdmin && setActiveTab && (
            <button
              onClick={() => setActiveTab('admin')}
              className="text-xs bg-[#1C1C1F] hover:bg-[#27272B] text-white border border-[#2E2E34] px-4 py-2 rounded-xl transition font-medium cursor-pointer"
            >
              Admin Dashboard
            </button>
          )}

          <button
            onClick={() => logout()}
            className="w-full sm:w-auto text-xs bg-rose-500/10 hover:bg-rose-500/20 text-[#F87171] border border-rose-500/30 px-4 py-2 rounded-xl transition flex items-center justify-center gap-2 font-medium cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
};
