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
  ArrowRight,
  Users,
  ExternalLink,
  CheckCircle2,
  Pencil,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { UserAvatar, getAvatarById } from './AvatarIcons.tsx';
import { buildReferralLink, getUserReferralCode } from '../utils/referral.ts';
import { triggerHurrayEffect } from '../utils/celebration.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import { formatMadridDate } from '../utils/serverTime.ts';

interface ProfileViewProps {
  onOpenSecurity: () => void;
  setActiveTab?: (tab: string) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({ onOpenSecurity, setActiveTab }) => {
  const { userProfile, wallet, isAdmin, logout } = useAuth();
  const [copiedId, setCopiedId] = useState(false);
  const [copiedRefLink, setCopiedRefLink] = useState(false);
  const myReferralCode = getUserReferralCode(userProfile?.uid, userProfile?.referralCode);
  const myReferralLink = buildReferralLink(myReferralCode);

  const handleCopyId = () => {
    if (userProfile?.uid) {
      navigator.clipboard.writeText(userProfile.uid);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    }
  };

  const currentAvatar = getAvatarById(userProfile?.avatar);
  const availableBalance = wallet?.availableBalance ?? 0;
  const totalDeposited = wallet?.totalDeposited ?? 0;
  const totalWithdrawn = wallet?.totalWithdrawn ?? 0;

  const joinDate = userProfile?.createdAt
    ? formatMadridDate(userProfile.createdAt, {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })
    : 'November 2026';

  return (
    <div className="w-full flex flex-col gap-3.5 sm:gap-4 animate-in fade-in duration-150 max-w-4xl mx-auto text-[#F4F4F5]">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Profile
          </h1>
          <p className="text-xs text-[#8E8E93] mt-0.5">
            Personal account details, avatars, and settings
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
            {/* Active User Avatar with Edit Icon */}
            <div className="relative inline-block shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab && setActiveTab('avatars')}
                className="group block relative cursor-pointer focus:outline-none"
                title="Click to change avatar"
              >
                <UserAvatar
                  avatarId={userProfile?.avatar}
                  size="xl"
                  className="ring-2 ring-white/10 group-hover:ring-white/40 shadow-lg transition"
                />
              </button>

              {/* Edit Avatar Pencil Button */}
              <button
                type="button"
                onClick={() => setActiveTab && setActiveTab('avatars')}
                className="absolute -bottom-1 -right-1 p-2 rounded-full bg-[#1C1C1F] hover:bg-[#27272B] text-white border border-[#2E2E34] shadow-lg transition active:scale-95 cursor-pointer flex items-center justify-center group"
                title="Edit Profile Avatar"
                aria-label="Edit Profile Avatar"
              >
                <Pencil className="w-3.5 h-3.5 text-[#D4D4D8] group-hover:text-white" />
              </button>
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                  {userProfile?.fullName || 'Account Member'}
                </h2>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#4ADE80] bg-[#0E2417] border border-[#173E27] px-2.5 py-0.5 rounded-full">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80]" />
                  Active
                </span>
              </div>
              <div className="flex items-center gap-2 mt-1">
                <p className="text-xs text-[#8E8E93]">
                  {userProfile?.email || 'No email registered'}
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab && setActiveTab('avatars')}
                  className="text-[11px] text-[#A1A1AA] hover:text-white underline cursor-pointer flex items-center gap-1"
                >
                  <Pencil className="w-2.5 h-2.5" />
                  <span>Change Avatar</span>
                </button>
              </div>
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

      {/* Invite Friends & Earn Card */}
      <div className="bg-[#141416] border border-[#242428] rounded-3xl p-4 sm:p-6 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="p-1 rounded-xl bg-[#222226] text-white">
                <Users className="w-3.5 h-3.5 text-[#4ADE80]" />
              </span>
              <h3 className="text-sm sm:text-base font-semibold text-white tracking-wide">
                Invite Friends &amp; Earn
              </h3>
              <span className="text-[10px] bg-[#18261E] border border-[#234A31] text-[#4ADE80] font-semibold px-2 py-0.5 rounded-full">
                5% Bonus
              </span>
            </div>
            <p className="text-xs text-[#8E8E93]">
              Earn a 5% bonus when people you invite deposit money and start a plan.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab && setActiveTab('referral')}
            className="text-xs bg-[#EAEAEA] hover:bg-white text-[#111113] font-semibold px-4 py-2 rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 shrink-0 self-start sm:self-auto"
          >
            <span>Open Referral Page</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Quick Link Share Box */}
        <div className="bg-[#101012] border border-[#222226] p-3 rounded-2xl flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          <div className="truncate">
            <span className="text-[10px] text-[#71717A] uppercase font-semibold block">Your Invite Link</span>
            <span className="font-mono text-xs text-[#D4D4D8] select-all truncate block">
              {myReferralLink}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(myReferralLink);
              triggerHurrayEffect({
                badge: 'Link Ready',
                title: 'Invite Link Copied!',
                subtitle: 'Share your link with friends to earn a 5% referral bonus.',
                intensity: 'subtle',
              });
              setCopiedRefLink(true);
              setTimeout(() => setCopiedRefLink(false), 2500);
            }}
            className="text-xs bg-[#1C1C1F] hover:bg-[#27272B] text-white border border-[#2E2E34] px-3 py-1.5 rounded-xl font-medium transition cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
          >
            {copiedRefLink ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#4ADE80]" />
                <span>Link Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Link</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Real Account Balances */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4 shadow-md">
          <span className="text-xs text-[#8E8E93] block font-medium">Available Balance</span>
          <span className="text-2xl text-white font-bold tracking-tight tabular-nums mt-1 block">
            ${availableBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[11px] text-[#71717A] mt-1 block">Ready to use or withdraw</span>
        </div>

        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4 shadow-md">
          <span className="text-xs text-[#8E8E93] block font-medium">Total Deposited</span>
          <span className="text-2xl text-white font-bold tracking-tight tabular-nums mt-1 block">
            ${totalDeposited.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[11px] text-[#71717A] mt-1 block">Total money added</span>
        </div>

        <div className="bg-[#141416] border border-[#242428] rounded-2xl p-4 shadow-md">
          <span className="text-xs text-[#8E8E93] block font-medium">Total Withdrawn</span>
          <span className="text-2xl text-white font-bold tracking-tight tabular-nums mt-1 block">
            ${totalWithdrawn.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
          <span className="text-[11px] text-[#71717A] mt-1 block">Total money sent out</span>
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

      {/* Sign Out, App Install & Admin Options */}
      <div className="bg-[#141416] border border-[#242428] rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-md">
        <div className="text-left w-full sm:w-auto space-y-1.5">
          <div>
            <span className="text-xs font-semibold text-white block">Keep Me Signed In</span>
            <span className="text-[11px] text-[#8E8E93]">
              You will stay signed in on this device until you tap Sign Out
            </span>
          </div>
          <PWAInstallButton variant="full" />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto justify-end shrink-0">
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
