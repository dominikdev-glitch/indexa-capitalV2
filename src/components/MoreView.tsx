import React from 'react';
import {
  UserCheck,
  Wallet,
  History,
  Lock,
  ShieldCheck,
  HelpCircle,
  Bell,
  SlidersHorizontal,
  LogOut,
  ChevronRight,
  TrendingUp,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

interface MoreViewProps {
  setActiveTab: (tab: string) => void;
  onOpenDeposit: () => void;
  onOpenWithdraw: () => void;
}

export const MoreView: React.FC<MoreViewProps> = ({
  setActiveTab,
}) => {
  const { userProfile, wallet, unreadCount, isAdmin, signInWithDemoUser, logout } = useAuth();

  const menuSections = [
    {
      title: 'Wealth & Portfolio',
      items: [
        {
          id: 'investments',
          title: 'Fixed-Term Holdings',
          subtitle: '5% Daily ROI automated yield contracts',
          icon: TrendingUp,
          badge: '5% Daily',
        },
        {
          id: 'wallet',
          title: 'Account Balance',
          subtitle: `$${(wallet?.availableBalance ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} available`,
          icon: Wallet,
          badge: null,
        },
        {
          id: 'transactions',
          title: 'Activity & History',
          subtitle: 'Deposits, 5% daily yields, and withdrawals',
          icon: History,
          badge: null,
        },
      ],
    },
    {
      title: 'Account Settings',
      items: [
        {
          id: 'profile',
          title: 'Investor Profile',
          subtitle: userProfile?.fullName || userProfile?.email || 'Active Member',
          icon: UserCheck,
          badge: null,
        },
        {
          id: 'settings',
          title: 'Security & Password',
          subtitle: 'Account security and sessions',
          icon: Lock,
          badge: null,
        },
      ],
    },
    {
      title: 'Support',
      items: [
        {
          id: 'notifications',
          title: 'Notifications',
          subtitle: unreadCount > 0 ? `${unreadCount} unread notices` : 'All caught up',
          icon: Bell,
          badge: unreadCount > 0 ? `${unreadCount}` : null,
        },
        {
          id: 'support',
          title: 'Support & Help',
          subtitle: 'Frequently asked questions & assistance',
          icon: HelpCircle,
          badge: null,
        },
      ],
    },
  ];

  return (
    <div className="h-full flex flex-col justify-between overflow-y-auto gap-3.5 animate-in fade-in duration-150 pb-20 max-w-5xl mx-auto w-full text-[#F4F4F5]">
      {/* Header Profile Identity Card */}
      <div className="bg-[#141416] border border-[#242428] rounded-3xl p-4 sm:p-5 shrink-0 flex items-center justify-between shadow-xl">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-[#1C1C1F] border border-[#2E2E34] flex items-center justify-center font-serif text-xl text-white shrink-0 shadow-sm">
            {userProfile?.fullName?.[0]?.toUpperCase() || userProfile?.email?.[0]?.toUpperCase() || 'U'}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-serif text-lg sm:text-xl font-normal text-white truncate">
                {userProfile?.fullName || 'Account Member'}
              </h2>
              <span className="text-[10px] bg-[#18261E] text-[#4ADE80] border border-[#234A31] px-2 py-0.5 rounded-md font-medium">
                Active
              </span>
            </div>
            <p className="text-xs text-[#8E8E93] truncate mt-0.5">
              {userProfile?.email || 'Member'}
            </p>
          </div>
        </div>

        <button
          onClick={() => setActiveTab('profile')}
          className="text-xs bg-[#1C1C1F] hover:bg-[#27272B] text-white border border-[#2E2E34] px-3.5 py-2 rounded-xl transition flex items-center gap-1.5 font-medium shrink-0 cursor-pointer"
        >
          <span>View Profile</span>
          <ChevronRight className="w-3.5 h-3.5 text-[#8E8E93]" />
        </button>
      </div>

      {/* Main Grid: Grouped Navigation Tiles */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {menuSections.map((section, idx) => (
          <div
            key={idx}
            className="bg-[#141416] border border-[#242428] rounded-3xl p-4 flex flex-col justify-between shadow-md"
          >
            <span className="text-[11px] font-semibold text-[#8E8E93] uppercase tracking-wider block mb-3">
              {section.title}
            </span>
            <div className="space-y-2 flex-1 flex flex-col justify-around">
              {section.items.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => setActiveTab(item.id)}
                    className="w-full bg-[#101012] hover:bg-[#18181A] border border-[#222226] hover:border-[#38383E] p-3 rounded-2xl text-left transition flex items-center justify-between group cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-[#1C1C1F] text-white flex items-center justify-center shrink-0 group-hover:scale-105 transition border border-[#26262B]">
                        <Icon className="w-4 h-4 text-white" />
                      </div>
                      <div className="min-w-0">
                        <span className="text-xs font-semibold text-white group-hover:text-white block truncate">
                          {item.title}
                        </span>
                        <span className="text-[10px] text-[#71717A] block truncate">
                          {item.subtitle}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 ml-2">
                      {item.badge && (
                        <span className="text-[9px] bg-[#222226] text-white border border-[#2E2E34] px-1.5 py-0.5 rounded font-medium">
                          {item.badge}
                        </span>
                      )}
                      <ChevronRight className="w-3.5 h-3.5 text-[#71717A] group-hover:text-white transition" />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Bottom Action Footer: Role Switcher & Sign Out */}
      <div className="bg-[#141416] border border-[#242428] rounded-3xl p-3.5 shrink-0 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-md">
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <span className="text-[11px] text-[#8E8E93] font-medium shrink-0">Demo Mode:</span>
          <div className="flex items-center gap-1 bg-[#101012] p-1 rounded-xl border border-[#222226]">
            <button
              onClick={() => {
                signInWithDemoUser('investor');
                setActiveTab('dashboard');
              }}
              className={`text-[11px] px-3 py-1 rounded-lg font-medium transition cursor-pointer ${
                !isAdmin
                  ? 'bg-white text-[#111113] shadow-sm font-semibold'
                  : 'text-[#71717A] hover:text-white'
              }`}
            >
              Investor
            </button>
            <button
              onClick={() => {
                signInWithDemoUser('admin');
                setActiveTab('admin');
              }}
              className={`text-[11px] px-3 py-1 rounded-lg font-medium transition cursor-pointer ${
                isAdmin
                  ? 'bg-white text-[#111113] shadow-sm font-semibold'
                  : 'text-[#71717A] hover:text-white'
              }`}
            >
              Owner / Admin
            </button>
          </div>
          {isAdmin && (
            <button
              onClick={() => setActiveTab('admin')}
              className="text-[11px] bg-[#1C1C1F] hover:bg-[#27272B] text-white border border-[#2E2E34] px-3 py-1 rounded-xl transition flex items-center gap-1.5 cursor-pointer"
            >
              <SlidersHorizontal className="w-3 h-3" />
              <span>Admin Console</span>
            </button>
          )}
        </div>

        {/* Sign Out Button */}
        <button
          onClick={() => logout()}
          className="w-full sm:w-auto text-xs bg-[#1C1C1F] hover:bg-rose-950/30 text-[#F87171] border border-[#2E2E34] hover:border-rose-900/50 px-4 py-2 rounded-xl transition flex items-center justify-center gap-1.5 font-medium cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out / Switch Session</span>
        </button>
      </div>
    </div>
  );
};
