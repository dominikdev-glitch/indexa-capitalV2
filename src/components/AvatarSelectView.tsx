import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { triggerHurrayEffect } from '../utils/celebration.ts';
import { AVATAR_OPTIONS, AvatarGraphic, UserAvatar } from './AvatarIcons.tsx';

interface AvatarSelectViewProps {
  setActiveTab: (tab: string) => void;
}

export const AvatarSelectView: React.FC<AvatarSelectViewProps> = ({ setActiveTab }) => {
  const { userProfile, updateAvatar } = useAuth();
  const [updatedNotice, setUpdatedNotice] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  const selectedAvatarId = userProfile?.avatar || 'avatar_1';

  const handleSelectAvatar = async (option: (typeof AVATAR_OPTIONS)[0]) => {
    if (savingId) return;
    setSavingId(option.id);
    try {
      await updateAvatar(option.id);
      triggerHurrayEffect({
        badge: 'Identity Updated',
        title: 'Profile Avatar Updated',
        intensity: 'subtle',
      });
      setUpdatedNotice('Profile avatar updated');
      setTimeout(() => setUpdatedNotice(null), 3000);
    } catch (e) {
      console.warn('Avatar update failed:', e);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="w-full flex flex-col gap-4 animate-in fade-in duration-150 max-w-4xl mx-auto text-[#F4F4F5]">
      {/* Top Navigation & Back Header */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={() => setActiveTab('profile')}
          className="text-xs bg-[#141416] hover:bg-[#1C1C1F] text-[#D4D4D8] hover:text-white border border-[#242428] px-3.5 py-2 rounded-xl transition flex items-center gap-2 font-medium cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Profile</span>
        </button>

        {updatedNotice && (
          <span className="inline-flex items-center gap-1.5 text-xs text-[#4ADE80] bg-[#18261E] border border-[#234A31] px-3.5 py-1.5 rounded-xl animate-in fade-in">
            <CheckCircle2 className="w-4 h-4" />
            <span>{updatedNotice}</span>
          </span>
        )}
      </div>

      {/* Main Title & Description Card */}
      <div className="bg-[#141416] border border-[#242428] rounded-3xl p-5 sm:p-6 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                Profile Avatar Gallery
              </h1>
              <span className="text-[10px] bg-[#1F1F24] border border-[#2E2E34] text-[#EAEAEA] font-semibold px-2.5 py-0.5 rounded-full">
                10 Avatars (5 Per Row)
              </span>
            </div>
            <p className="text-xs text-[#8E8E93] mt-1">
              Select your persona avatar. Your profile updates instantly across all portfolio statements.
            </p>
          </div>

          {/* Current Active Preview */}
          <div className="flex items-center gap-3 bg-[#101012] border border-[#222226] p-2.5 sm:p-3 rounded-2xl shrink-0">
            <UserAvatar avatarId={selectedAvatarId} size="md" className="ring-1 ring-white/20" />
            <div className="text-left">
              <span className="text-[10px] text-[#71717A] uppercase font-semibold block">Active Persona</span>
              <span className="text-xs font-semibold text-white">
                Avatar #{selectedAvatarId.replace('avatar_', '')}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 10 Persona Avatar Grid (2 Rows of 5, clean with no names or executive titles) */}
      <div className="bg-[#141416] border border-[#242428] rounded-3xl p-4 sm:p-6 shadow-xl">
        <div className="grid grid-cols-5 gap-2.5 sm:gap-4">
          {AVATAR_OPTIONS.map((option) => {
            const isSelected = selectedAvatarId === option.id;

            return (
              <button
                key={option.id}
                type="button"
                onClick={() => handleSelectAvatar(option)}
                className={`relative flex items-center justify-center p-2 sm:p-3 rounded-2xl border transition-all cursor-pointer group active:scale-95 ${
                  isSelected
                    ? 'bg-[#1C1C22] border-white ring-2 ring-white/80 shadow-lg shadow-black/60'
                    : 'bg-[#101012] border-[#222226] hover:border-[#3E3E46] hover:bg-[#161619]'
                }`}
                title={`Avatar ${option.id.replace('avatar_', '')}`}
              >
                {/* Selected Checkmark Badge */}
                {isSelected && (
                  <span className="absolute top-2 right-2 w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-white text-black flex items-center justify-center shadow-lg z-10">
                    <Check className="w-2.5 h-2.5 sm:w-3 sm:h-3 stroke-[3]" />
                  </span>
                )}

                {/* Avatar Portrait Circle - Clean, No Text */}
                <div
                  className={`w-12 h-12 sm:w-16 sm:h-16 rounded-full overflow-hidden transition-transform group-hover:scale-105 ${
                    isSelected ? 'ring-2 ring-white' : 'ring-1 ring-[#2E2E34]'
                  }`}
                >
                  <AvatarGraphic id={option.id} className="w-full h-full object-cover" />
                </div>
              </button>
            );
          })}
        </div>

        {/* Bottom CTA to Return */}
        <div className="mt-6 pt-4 border-t border-[#1F1F24] flex flex-col sm:flex-row items-center justify-between gap-3">
          <span className="text-xs text-[#8E8E93] flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#4ADE80]" />
            Changes sync automatically with your secure investor session
          </span>
          <button
            type="button"
            onClick={() => setActiveTab('profile')}
            className="w-full sm:w-auto text-xs bg-[#EAEAEA] hover:bg-white text-[#111113] font-semibold px-5 py-2.5 rounded-xl transition cursor-pointer"
          >
            Save & Return to Profile
          </button>
        </div>
      </div>
    </div>
  );
};
