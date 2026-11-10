import {
  Home,
  Layers,
  ArrowDownLeft,
  FileText,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

interface BottomNavProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onOpenDeposit: () => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  setActiveTab,
}) => {
  const { unreadCount } = useAuth();

  const isHome = activeTab === 'dashboard';
  const isPlan = ['plans', 'investments'].includes(activeTab);
  const isDeposit = activeTab === 'deposit';
  const isActivity = activeTab === 'transactions';
  const isProfile = ['profile', 'more', 'settings', 'support', 'admin', 'notifications'].includes(activeTab);

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 bg-[#0A0A0B]/90 backdrop-blur-xl border-t border-[#1C1C20] select-none pb-[env(safe-area-inset-bottom,0px)]">
      <div className="max-w-xl mx-auto h-14 sm:h-15 px-3 sm:px-6 flex items-center justify-around">
        {/* 1. Home */}
        <button
          onClick={() => setActiveTab('dashboard')}
          className={`flex flex-col items-center justify-center gap-1 py-1 px-2.5 rounded-xl transition-all cursor-pointer ${
            isHome
              ? 'text-white font-medium scale-105'
              : 'text-[#71717A] hover:text-[#A1A1AA]'
          }`}
        >
          <Home className={`w-4.5 h-4.5 ${isHome ? 'text-white stroke-[2.2]' : 'text-[#71717A]'}`} />
          <span className="text-[10px] sm:text-[11px] tracking-tight">Home</span>
        </button>

        {/* 2. Plan */}
        <button
          onClick={() => setActiveTab('plans')}
          className={`flex flex-col items-center justify-center gap-1 py-1 px-2.5 rounded-xl transition-all cursor-pointer ${
            isPlan
              ? 'text-white font-medium scale-105'
              : 'text-[#71717A] hover:text-[#A1A1AA]'
          }`}
        >
          <Layers className={`w-4.5 h-4.5 ${isPlan ? 'text-white stroke-[2.2]' : 'text-[#71717A]'}`} />
          <span className="text-[10px] sm:text-[11px] tracking-tight">Plan</span>
        </button>

        {/* 3. Deposit */}
        <button
          onClick={() => setActiveTab('deposit')}
          className={`flex flex-col items-center justify-center gap-1 py-1 px-2.5 rounded-xl transition-all cursor-pointer ${
            isDeposit
              ? 'text-white font-medium scale-105'
              : 'text-[#71717A] hover:text-[#A1A1AA]'
          }`}
        >
          <ArrowDownLeft className={`w-4.5 h-4.5 ${isDeposit ? 'text-white stroke-[2.2]' : 'text-[#71717A]'}`} />
          <span className="text-[10px] sm:text-[11px] tracking-tight">Deposit</span>
        </button>

        {/* 4. Activity */}
        <button
          onClick={() => setActiveTab('transactions')}
          className={`flex flex-col items-center justify-center gap-1 py-1 px-2.5 rounded-xl transition-all cursor-pointer ${
            isActivity
              ? 'text-white font-medium scale-105'
              : 'text-[#71717A] hover:text-[#A1A1AA]'
          }`}
        >
          <FileText className={`w-4.5 h-4.5 ${isActivity ? 'text-white stroke-[2.2]' : 'text-[#71717A]'}`} />
          <span className="text-[10px] sm:text-[11px] tracking-tight">Activity</span>
        </button>

        {/* 5. Profile */}
        <button
          onClick={() => setActiveTab('profile')}
          className={`flex flex-col items-center justify-center gap-1 py-1 px-2.5 rounded-xl transition-all cursor-pointer relative ${
            isProfile
              ? 'text-white font-medium scale-105'
              : 'text-[#71717A] hover:text-[#A1A1AA]'
          }`}
        >
          <User className={`w-4.5 h-4.5 ${isProfile ? 'text-white stroke-[2.2]' : 'text-[#71717A]'}`} />
          <span className="text-[10px] sm:text-[11px] tracking-tight">Profile</span>
          {unreadCount > 0 && (
            <span className="absolute top-1 right-2.5 w-1.5 h-1.5 rounded-full bg-white ring-2 ring-[#0A0A0B]" />
          )}
        </button>
      </div>
    </nav>
  );
};
