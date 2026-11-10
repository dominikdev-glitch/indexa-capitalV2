import React, { useState } from 'react';
import {
  Bell,
  CheckCircle2,
  TrendingUp,
  AlertTriangle,
  Info,
  Check,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

export const NotificationsView: React.FC = () => {
  const { notifications, unreadCount, markNotificationAsRead } = useAuth();
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  const filtered = notifications.filter((n) => {
    if (filter === 'unread') return !n.read;
    return true;
  });

  const handleMarkAllRead = async () => {
    for (const n of notifications) {
      if (!n.read) await markNotificationAsRead(n.id);
    }
  };

  return (
    <div className="h-full flex flex-col overflow-hidden gap-3.5 animate-in fade-in duration-200 max-w-4xl mx-auto w-full text-[#F4F4F5]">
      {/* Top Header */}
      <div className="bg-[#141416] border border-[#242428] rounded-2xl sm:rounded-3xl p-4 sm:p-5 shrink-0 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="p-1 rounded-lg bg-[#1C1C1F] text-white">
                <Bell className="w-4 h-4" />
              </span>
              <h1 className="text-base sm:text-lg font-serif font-normal text-white tracking-tight">
                Notifications
              </h1>
              {unreadCount > 0 && (
                <span className="text-[10px] text-[#4ADE80] bg-[#18261E] border border-[#234A31] px-2 py-0.5 rounded-full font-semibold">
                  {unreadCount} Unread
                </span>
              )}
            </div>
            <p className="text-xs text-[#8E8E93] mt-0.5">
              Updates on 5% daily yields, deposit confirmations, and account activity.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllRead}
                className="text-xs bg-[#101012] hover:bg-[#1C1C1F] text-[#EAEAEA] border border-[#242428] px-3.5 py-1.5 rounded-xl transition flex items-center gap-1.5 cursor-pointer font-medium"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Mark All Read</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-1 bg-[#101012] p-1 rounded-xl border border-[#222226] text-xs mt-3.5 w-fit">
          <button
            onClick={() => setFilter('all')}
            className={`px-3 py-1 rounded-lg font-medium transition cursor-pointer ${
              filter === 'all'
                ? 'bg-white text-[#111113] shadow-sm font-semibold'
                : 'text-[#8E8E93] hover:text-white'
            }`}
          >
            All Alerts ({notifications.length})
          </button>
          <button
            onClick={() => setFilter('unread')}
            className={`px-3 py-1 rounded-lg font-medium transition cursor-pointer ${
              filter === 'unread'
                ? 'bg-white text-[#111113] shadow-sm font-semibold'
                : 'text-[#8E8E93] hover:text-white'
            }`}
          >
            Unread ({unreadCount})
          </button>
        </div>
      </div>

      {/* Bounded Scrollable Notification List */}
      <div className="flex-1 min-h-0 bg-[#141416] border border-[#242428] rounded-2xl sm:rounded-3xl flex flex-col overflow-hidden shadow-xl">
        {filtered.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#1C1C1F] border border-[#2E2E34] flex items-center justify-center mb-3">
              <Bell className="w-6 h-6 text-[#71717A]" />
            </div>
            <p className="text-white text-sm font-serif font-normal">No Notifications</p>
            <p className="text-[#8E8E93] text-xs mt-1">
              You are completely up to date with your account activity.
            </p>
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#1F1F24]">
            {filtered.map((item) => {
              const isProfit = item.type === 'investment' || item.type === 'maturity' || item.title?.includes('5%');
              const isDeposit = item.type === 'deposit';
              const isSecurity = item.type === 'security';

              return (
                <div
                  key={item.id}
                  onClick={() => !item.read && markNotificationAsRead(item.id)}
                  className={`p-3.5 sm:p-4 transition flex items-start gap-3 cursor-pointer ${
                    !item.read ? 'bg-[#101012]/70 hover:bg-[#1A1A1E]' : 'hover:bg-[#18181C]'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 border ${
                      isProfit || isDeposit
                        ? 'bg-[#18261E] text-[#4ADE80] border-[#234A31]'
                        : isSecurity
                        ? 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                        : 'bg-[#1C1C1F] text-white border-[#2E2E34]'
                    }`}
                  >
                    {isProfit ? (
                      <TrendingUp className="w-4 h-4" />
                    ) : isDeposit ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : isSecurity ? (
                      <AlertTriangle className="w-4 h-4" />
                    ) : (
                      <Info className="w-4 h-4" />
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <h4 className="text-xs font-semibold text-white truncate">{item.title}</h4>
                      <span className="text-[10px] text-[#71717A] shrink-0 flex items-center gap-1">
                        <Clock className="w-2.5 h-2.5" />
                        {new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p className="text-xs text-[#A1A1AA] leading-relaxed">
                      {item.message}
                    </p>
                  </div>

                  {!item.read && (
                    <span className="w-2 h-2 rounded-full bg-[#4ADE80] shrink-0 mt-2" />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
