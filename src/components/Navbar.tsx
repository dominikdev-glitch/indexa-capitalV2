import React from 'react';
import { Bell, Globe } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { UserAvatar } from './AvatarIcons.tsx';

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

  return (
    <header className="sticky top-0 z-40 w-full bg-[#0A0A0B]/95 backdrop-blur-md border-b border-[#1E1E22]">
      <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between">
        {/* Left: Brand Logo */}
        <div
          onClick={() => setActiveTab('dashboard')}
          className="flex items-center gap-2 cursor-pointer select-none active:opacity-80 transition"
        >
          <img
            src="/logo.jpeg"
            alt="Indexa Capital"
            className="h-8 sm:h-9 w-auto max-h-9 max-w-[150px] sm:max-w-[200px] object-contain rounded-lg shadow-sm"
          />
        </div>

        {/* Right: Landing View, Notifications Bell & Profile Avatar */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={() => setActiveTab('landing')}
            className="text-[11px] text-[#A1A1AA] hover:text-white bg-[#141416] hover:bg-[#1E1E22] border border-[#242428] px-2.5 sm:px-3 py-1.5 rounded-xl transition font-medium cursor-pointer flex items-center gap-1.5 active:scale-95"
            title="View Public Landing Page"
          >
            <Globe className="w-3.5 h-3.5 text-[#4ADE80]" />
            <span className="hidden sm:inline">Landing Page</span>
          </button>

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
