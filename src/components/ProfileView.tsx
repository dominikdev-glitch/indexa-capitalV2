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
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { useAuth } from '../context/AuthContext.tsx';
import { AVATAR_OPTIONS, UserAvatar, getAvatarById, AvatarGraphic } from './AvatarIcons.tsx';

interface ProfileViewProps {
  onOpenSecurity: () => void;
  setActiveTab?: (tab: string) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({ onOpenSecurity, setActiveTab }) => {
  const { userProfile, wallet, isAdmin, logout, updateAvatar } = useAuth();
  const [copiedId, setCopiedId] = useState(false);
  const [updatedAvatarNotice, setUpdatedAvatarNotice] = useState<string | null>(null);

  const handleCopyId = () => {
    if (userProfile?.uid) {
      navigator.clipboard.writeText(userProfile.uid);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    }
  };

  const handleSelectAvatar = async (option: typeof AVATAR_OPTIONS[0]) => {
    try {
      await updateAvatar(option.id);
      setUpdatedAvatarNotice('Avatar updated');
      confetti({
        particleCount: 45,
        spread: 55,
        origin: { y: 0.6 },
      });
      setTimeout(() => setUpdatedAvatarNotice(null), 3000);
    } catch (e) {
      console.warn('Avatar update notice:', e);
    }
  };

  const currentAvatar = getAvatarById(userProfile?.avatar);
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
    <div className="w-full flex flex-col gap-3.5 sm:gap-4 animate-in fade-in duration-150 max-w-4xl mx-auto text-[#F4F4F5]">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-normal text-white tracking-tight">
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
            {/* Active User Avatar Icon */}
            <UserAvatar
              avatarId={userProfile?.avatar}
              size="xl"
              className="ring-2 ring-white/10 shadow-lg"
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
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

      {/* 10 Persona Avatar Selector - 5 per row, Clean Avatars without text */}
      <div className="bg-[#141416] border border-[#242428] rounded-3xl p-4 sm:p-6 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3.5">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm sm:text-base font-semibold text-white tracking-wide">
                Choose Profile Avatar
              </h3>
              <span className="text-[10px] bg-[#1F1F24] border border-[#2E2E34] text-[#EAEAEA] font-medium px-2 py-0.5 rounded-full">
                10 Avatars (5 Per Row)
              </span>
            </div>
            <p className="text-xs text-[#8E8E93] mt-0.5">
              Select an investor persona avatar for your account profile
            </p>
          </div>

          {updatedAvatarNotice && (
            <span className="inline-flex items-center gap-1.5 text-xs text-[#4ADE80] bg-[#18261E] border border-[#234A31] px-3 py-1 rounded-xl animate-in fade-in self-start sm:self-auto">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{updatedAvatarNotice}</span>
            </span>
          )}
        </div>

        {/* 10 Avatars in a strict 5-column grid (5 per row) */}
        <div className="grid grid-cols-5 gap-2 sm:gap-3">
          {AVATAR_OPTIONS.map((option) => {
            const isSelected = (userProfile?.avatar || 'avatar_1') === option.id;

            return (
              <button
                key={option.id}
                type="button"
                onClick={() => handleSelectAvatar(option)}
                className={`relative flex items-center justify-center p-2 sm:p-2.5 rounded-2xl border transition-all cursor-pointer group active:scale-95 ${
                  isSelected
                    ? 'bg-[#1C1C22] border-white ring-2 ring-white/60 shadow-lg shadow-black/50'
                    : 'bg-[#101012] border-[#222226] hover:border-[#38383E] hover:bg-[#161619]'
                }`}
                title={`Avatar ${option.id.replace('avatar_', '')}`}
              >
                {/* Selected Checkmark Badge */}
                {isSelected && (
                  <span className="absolute top-1.5 right-1.5 w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-full bg-white text-black flex items-center justify-center shadow-md z-10">
                    <Check className="w-2 h-2 sm:w-2.5 sm:h-2.5 stroke-[3]" />
                  </span>
                )}

                {/* Character Avatar Portrait */}
                <div
                  className={`w-11 h-11 sm:w-14 sm:h-14 rounded-full overflow-hidden transition-transform group-hover:scale-105 ${
                    isSelected ? 'ring-2 ring-white' : 'ring-1 ring-[#2E2E34]'
                  }`}
                >
                  <AvatarGraphic id={option.id} className="w-full h-full object-cover" />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Referral & Partnership Program Card */}
      <div className="bg-[#141416] border border-[#242428] rounded-3xl p-4 sm:p-6 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="p-1 rounded-xl bg-[#222226] text-white">
                <Users className="w-3.5 h-3.5 text-[#4ADE80]" />
              </span>
              <h3 className="text-sm sm:text-base font-semibold text-white tracking-wide">
                Referral & Partnership Program
              </h3>
              <span className="text-[10px] bg-[#18261E] border border-[#234A31] text-[#4ADE80] font-semibold px-2 py-0.5 rounded-full">
                10% Direct Commission
              </span>
            </div>
            <p className="text-xs text-[#8E8E93]">
              Earn 10% instant commission on deposits and investments made by invited partners.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab && setActiveTab('referral')}
            className="text-xs bg-[#EAEAEA] hover:bg-white text-[#111113] font-semibold px-4 py-2 rounded-xl transition cursor-pointer flex items-center justify-center gap-1.5 shrink-0 self-start sm:self-auto"
          >
            <span>Partnership Hub</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Quick Link Share Box */}
        <div className="bg-[#101012] border border-[#222226] p-3 rounded-2xl flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
          <div className="truncate">
            <span className="text-[10px] text-[#71717A] uppercase font-semibold block">Your Partner Link</span>
            <span className="font-mono text-xs text-[#D4D4D8] select-all truncate block">
              https://indexacapitaltrades.com/ref/{userProfile?.uid?.slice(0, 8).toLowerCase() || 'partner'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              const link = `https://indexacapitaltrades.com/ref/${userProfile?.uid?.slice(0, 8).toLowerCase() || 'partner'}`;
              navigator.clipboard.writeText(link);
              confetti({ particleCount: 35, spread: 50, origin: { y: 0.6 } });
              setUpdatedAvatarNotice('Referral link copied');
              setTimeout(() => setUpdatedAvatarNotice(null), 2500);
            }}
            className="text-xs bg-[#1C1C1F] hover:bg-[#27272B] text-white border border-[#2E2E34] px-3 py-1.5 rounded-xl font-medium transition cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Copy Link</span>
          </button>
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
