import React, { useState } from 'react';
import {
  Bell,
  CheckCircle2,
  TrendingUp,
  AlertTriangle,
  Info,
  Check,
  ShieldCheck,
  Trash2,
  Clock,
  Sparkles,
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
    <div className="h-full flex flex-col overflow-hidden gap-3 animate-in fade-in duration-200">
      {/* Top Header */}
      <div className="bg-[#141416] border border-[#242428] rounded-lg p-3 sm:p-4 shrink-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#EAEAEA]" />
              <h1 className="text-base sm:text-lg font-bold text-white  tracking-tight">
                Notifications & System Alerts
              </h1>
              {unreadCount > 0 && (
                <span className="text-[10px]  text-[#EAEAEA] bg-[#222226] border border-[#2E2E34] px-2 py-0.5 rounded font-bold">
                  {unreadCount} Unread
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#8E8E93]  mt-0.5">
              Live updates on 5% daily yield distributions, deposit confirmations, and account security.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllRead}
                className="text-xs  bg-[#101012] hover:bg-[#1C1C1F] text-[#EAEAEA] border border-[#242428] px-3 py-1.5 rounded transition flex items-center gap-1.5"
              >
                <Check className="w-3.5 h-3.5" />
                Mark All as Read
              </button>
            )}
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-1 bg-[#101012] p-1 rounded border border-[#242428] text-[11px]  mt-3 w-fit">
          <button
            onClick={() => setFilter('all')}
            className={`px-3 py-1 rounded transition ${
              filter === 'all'
                ? 'bg-sky-500/15 text-white border border-[#2E2E34]'
                : 'text-[#8E8E93] hover:text-white'
            }`}
          >
            All Alerts ({notifications.length})
          </button>
          <button
            onClick={() => setFilter('unread')}
            className={`px-3 py-1 rounded transition ${
              filter === 'unread'
                ? 'bg-sky-500/15 text-white border border-[#2E2E34]'
                : 'text-[#8E8E93] hover:text-white'
            }`}
          >
            Unread ({unreadCount})
          </button>
        </div>
      </div>

      {/* Bounded Scrollable Notification List */}
      <div className="flex-1 min-h-0 bg-[#141416] border border-[#242428] rounded-lg flex flex-col overflow-hidden">
        {filtered.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center ">
            <Bell className="w-8 h-8 text-slate-600 mb-2" />
            <p className="text-[#D4D4D8] text-xs font-semibold">No Notifications</p>
            <p className="text-[#71717A] text-[11px] mt-1">
              You are completely up to date with your investment alerts.
            </p>
          </div>
        ) : (
          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#242428]">
            {filtered.map((item) => {
              const isProfit = item.type === 'investment' || item.type === 'maturity' || item.title?.includes('5%');
              const isDeposit = item.type === 'deposit';
              const isSecurity = item.type === 'security';

              return (
                <div
                  key={item.id}
                  onClick={() => !item.read && markNotificationAsRead(item.id)}
                  className={`p-3.5 sm:p-4 transition flex items-start gap-3 cursor-pointer ${
                    !item.read ? 'bg-[#101012]/60 hover:bg-[#242428]/30' : 'hover:bg-[#242428]/20'
                  }`}
                >
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                      isProfit
                        ? 'bg-sky-500/15 text-[#EAEAEA] border border-[#2E2E34]'
                        : isDeposit
                        ? 'bg-blue-500/15 text-blue-400 border border-blue-500/30'
                        : isSecurity
                        ? 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
                        : 'bg-purple-500/15 text-purple-400 border border-purple-500/30'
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
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <h4 className="text-xs font-bold text-white  truncate">
                        {item.title}
                      </h4>
                      <span className="text-[10px] text-[#71717A]  shrink-0 flex items-center gap-1">
                        <Clock className="w-2.5 h-2.5" />
                        {new Date(item.createdAt).toLocaleTimeString('en-US', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#D4D4D8]  leading-relaxed">
                      {item.message}
                    </p>
                  </div>

                  {!item.read && (
                    <span className="w-2 h-2 rounded-full bg-sky-400 shrink-0 mt-2" />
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
