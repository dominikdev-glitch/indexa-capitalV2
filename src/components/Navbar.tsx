import React from 'react';
import { Bell } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { UserAvatar } from './AvatarIcons.tsx';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import { useMadridServerClock } from '../utils/serverTime.ts';

interface NavbarProps {
  onOpenDeposit: () => void;
  onOpenWithdraw: () => void;
  onToggleNotifications: () => void;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onToggleSidebar?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  onToggleNotifications,
}) => {
  const { unreadCount, userProfile } = useAuth();
  const madridClock = useMadridServerClock();

  return (
    <header className="sticky top-0 z-40 w-full bg-[#0A0A0B]/95 backdrop-blur-md border-b border-[#1E1E22] pt-[env(safe-area-inset-top,0px)]">
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2">
        {/* Left: Brand Logo */}
        <div
          onClick={() => setActiveTab('dashboard')}
          className="flex items-center gap-2 cursor-pointer select-none active:opacity-80 transition shrink-0"
        >
          <img
            src="/logo.jpeg"
            alt="Indexa Capital"
            className="h-8 sm:h-9 w-auto max-h-9 max-w-[150px] sm:max-w-[200px] object-contain rounded-lg shadow-sm"
          />
        </div>

        {/* Center: Live Madrid Server Time */}
        <div className="hidden md:flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-[#8E8E93] bg-[#121215] border border-[#222228] px-3 py-1 rounded-lg">
          <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80]" />
          <span>Madrid Server</span>
          <span className="text-white font-semibold">{madridClock.time}</span>
          <span>{madridClock.zoneAbbr}</span>
        </div>

        {/* Right: PWA Install, Notifications Bell & Profile Avatar */}
        <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
          <PWAInstallButton variant="compact" />
          <button
            onClick={() => {
              if (onToggleNotifications) onToggleNotifications();
              else setActiveTab('notifications');
            }}
            className={`relative p-2 text-[#8E8E93] hover:text-white rounded-xl hover:bg-[#18181A] transition active:scale-95 cursor-pointer ${
              activeTab === 'notifications' ? 'text-white bg-[#18181A]' : ''
            }`}
            title="Notifications"
            aria-label="Notifications"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-[#4ADE80] rounded-full ring-2 ring-[#0A0A0B]" />
            )}
          </button>

          <button
            onClick={() => setActiveTab('profile')}
            className={`cursor-pointer transition active:scale-95 p-0.5 rounded-xl border ${
              activeTab === 'profile' ? 'border-white/50 ring-1 ring-white/30' : 'border-transparent hover:border-[#2E2E34]'
            }`}
            title="View Profile"
            aria-label="Profile Avatar"
          >
            <UserAvatar avatarId={userProfile?.avatar} size="sm" />
          </button>
        </div>
      </div>
    </header>
  );
};
