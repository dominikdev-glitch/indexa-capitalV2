import React from 'react';
import { Bell } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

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
  const { unreadCount } = useAuth();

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

        {/* Right: Notifications Bell */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              if (onToggleNotifications) onToggleNotifications();
              else setActiveTab('notifications');
            }}
            className={`relative p-2.5 text-[#8E8E93] hover:text-white rounded-xl hover:bg-[#18181A] transition active:scale-95 cursor-pointer ${
              activeTab === 'notifications' ? 'text-white bg-[#18181A]' : ''
            }`}
            title="Notifications"
            aria-label="Notifications"
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute top-2 right-2 w-2 h-2 bg-[#4ADE80] rounded-full ring-2 ring-[#0A0A0B]" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
};
