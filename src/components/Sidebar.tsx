import React from 'react';
import {
  LayoutGrid,
  TrendingUp,
  Wallet,
  ShieldCheck,
  SlidersHorizontal,
  History,
  Bell,
  User,
  Lock,
  HelpCircle,
  FileText,
  X,
  ArrowUpRight,
  Layers,
  Users,
  Globe,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { UserAvatar } from './AvatarIcons.tsx';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onClose?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ activeTab, setActiveTab, onClose }) => {
  const { isAdmin, userProfile, unreadCount } = useAuth();

  const coreNav = [
    {
      id: 'dashboard',
      label: 'Home',
      icon: LayoutGrid,
      badge: null,
    },
    {
      id: 'plans',
      label: 'Plans',
      icon: Layers,
      badge: '5% Daily',
    },
    {
      id: 'deposit',
      label: 'Deposit Funds',
      icon: Wallet,
      badge: 'Instant',
    },
    {
      id: 'withdraw',
      label: 'Withdraw Funds',
      icon: ArrowUpRight,
      badge: 'Payout',
    },
    {
      id: 'referral',
      label: 'Referral & Partner',
      icon: Users,
      badge: '10% Bonus',
    },
    {
      id: 'investments',
      label: 'Positions',
      icon: TrendingUp,
      badge: null,
    },
    {
      id: 'transactions',
      label: 'Activity',
      icon: FileText,
      badge: null,
    },
  ];

  const secondaryNav = [
    {
      id: 'profile',
      label: 'Profile & Account',
      icon: User,
      badge: null,
    },
    {
      id: 'settings',
      label: 'Security & 2FA',
      icon: Lock,
      badge: null,
    },
    {
      id: 'notifications',
      label: 'Notifications',
      icon: Bell,
      badge: unreadCount > 0 ? `${unreadCount}` : null,
    },
    {
      id: 'support',
      label: 'Help & Knowledge',
      icon: HelpCircle,
      badge: null,
    },
    {
      id: 'landing',
      label: 'Landing Website',
      icon: Globe,
      badge: 'Public',
    },
  ];

  return (
    <aside className="w-full bg-[#0A0A0B] border-r border-[#1E1E22] flex flex-col justify-between h-full px-4 pt-[calc(1rem+env(safe-area-inset-top,0px))] pb-[calc(1rem+env(safe-area-inset-bottom,0px))] overflow-hidden select-none">
      <div className="flex-1 min-h-0 flex flex-col justify-between overflow-hidden">
        {/* Brand Container in Editorial Serif */}
        <div className="mb-4 p-3 rounded-2xl bg-[#141416] border border-[#222226] flex items-center justify-between shadow-sm">
          <div
            onClick={() => {
              setActiveTab('dashboard');
              if (onClose) onClose();
            }}
            className="cursor-pointer flex items-center gap-2"
            title="Indexa Capital"
          >
            <img
              src="/logo.jpeg"
              alt="Indexa Capital"
              className="h-8 w-auto max-w-[130px] object-contain rounded-lg"
            />
          </div>
          {onClose ? (
            <button
              onClick={onClose}
              className="p-1 rounded-lg text-[#71717A] hover:text-white hover:bg-[#1F1F24] transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <span className="w-2 h-2 rounded-full bg-white/70" />
          )}
        </div>

        {/* Category 1: Core Navigation */}
        <div>
          <span className="text-[10px] uppercase tracking-wider text-[#71717A] font-semibold px-2.5 block mb-2">
            Navigation
          </span>
          <nav className="space-y-1">
            {coreNav.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveTab(item.id);
                    if (onClose) onClose();
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-medium transition text-left cursor-pointer ${
                    isActive
                      ? 'bg-[#1C1C1F] text-white border border-[#2A2A30] font-semibold shadow-sm'
                      : 'text-[#71717A] hover:text-[#D4D4D8] hover:bg-[#141416]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-[#71717A]'}`} />
                    <span className="truncate">{item.label}</span>
                  </div>
                  {item.badge && (
                    <span
                      className={`text-[9px] px-2 py-0.5 rounded-md font-medium ${
                        isActive
                          ? 'bg-white text-[#111113]'
                          : 'bg-[#222226] text-[#A1A1AA]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Category 2: Account & Support */}
        <div className="mt-3 pt-3 border-t border-[#1E1E22]">
          <span className="text-[10px] uppercase tracking-wider text-[#71717A] font-semibold px-2.5 block mb-2">
            Account & Security
          </span>
          <nav className="space-y-1">
            {secondaryNav.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveTab(item.id);
                    if (onClose) onClose();
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition text-left cursor-pointer ${
                    isActive
                      ? 'bg-[#1C1C1F] text-white border border-[#2A2A30] font-semibold'
                      : 'text-[#71717A] hover:text-[#D4D4D8] hover:bg-[#141416]'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-white' : 'text-[#71717A]'}`} />
                    <span className="truncate">{item.label}</span>
                  </div>
                  {item.badge && (
                    <span className="text-[9px] bg-[#222226] text-[#A1A1AA] px-1.5 py-0.5 rounded">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Category 3: Admin Operations (if Admin) */}
        {isAdmin && (
          <div className="mt-3 pt-2 border-t border-[#1E1E22]">
            <button
              onClick={() => {
                setActiveTab('admin');
                if (onClose) onClose();
              }}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition text-left cursor-pointer ${
                activeTab === 'admin'
                  ? 'bg-white text-[#111113] font-semibold'
                  : 'text-[#71717A] hover:text-white hover:bg-[#141416]'
              }`}
            >
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Admin Operations</span>
              </div>
              <span className="text-[9px] bg-[#222226] px-1.5 py-0.5 rounded">OPS</span>
            </button>
          </div>
        )}
      </div>

      {/* Mini Profile Card at Bottom */}
      <div
        onClick={() => setActiveTab('profile')}
        className="bg-[#141416] hover:bg-[#1A1A1E] border border-[#222226] rounded-2xl p-3 text-xs text-[#8E8E93] shrink-0 mt-3 cursor-pointer transition flex items-center gap-3 shadow-sm"
      >
        <UserAvatar
          avatarId={userProfile?.avatar}
          size="sm"
          className="shrink-0 ring-1 ring-[#2E2E34]"
        />
        <div className="min-w-0 flex-1">
          <div className="text-white font-medium truncate">
            {userProfile?.fullName || 'Account Member'}
          </div>
          <div className="text-[10px] text-[#71717A] truncate font-medium">
            Tier 1 Institutional
          </div>
        </div>
      </div>
    </aside>
  );
};
