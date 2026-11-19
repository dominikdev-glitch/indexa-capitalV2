import React from 'react';
import {
  Bell,
  CheckCircle2,
  TrendingUp,
  ArrowUpRight,
  ArrowDownLeft,
  ShieldAlert,
  Clock,
  X,
  Check,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { NotificationItem } from '../types/index.ts';
import { formatMadridDate, formatMadridTime } from '../utils/serverTime.ts';

interface NotificationsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({ isOpen, onClose }) => {
  const { notifications, unreadCount, markNotificationAsRead } = useAuth();

  if (!isOpen) return null;

  const getIcon = (type: NotificationItem['type']) => {
    switch (type) {
      case 'deposit':
        return <ArrowUpRight className="w-4 h-4 text-[#4ADE80]" />;
      case 'investment':
        return <TrendingUp className="w-4 h-4 text-[#4ADE80]" />;
      case 'withdrawal':
        return <ArrowDownLeft className="w-4 h-4 text-white" />;
      case 'maturity':
        return <CheckCircle2 className="w-4 h-4 text-[#4ADE80]" />;
      case 'security':
        return <ShieldAlert className="w-4 h-4 text-rose-400" />;
      default:
        return <Bell className="w-4 h-4 text-[#A1A1AA]" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-black/70 backdrop-blur-sm flex justify-end">
      <div className="w-full max-w-sm bg-[#0A0A0B] border-l border-[#242428] h-full shadow-2xl flex flex-col justify-between gap-3 px-4 sm:px-5 pt-[calc(1rem+env(safe-area-inset-top,0px))] sm:pt-[calc(1.25rem+env(safe-area-inset-top,0px))] pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] text-xs animate-in slide-in-from-right duration-200">
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="flex items-center justify-between border-b border-[#242428] pb-3 mb-4 shrink-0">
            <div className="flex items-center gap-2">
              <span className="p-1 rounded-lg bg-[#1C1C1F] text-white">
                <Bell className="w-4 h-4" />
              </span>
              <h3 className="text-sm font-semibold text-white tracking-wide">
                Notifications
              </h3>
              {unreadCount > 0 && (
                <span className="bg-[#18261E] text-[#4ADE80] border border-[#234A31] text-[10px] px-2 py-0.5 rounded-full font-semibold">
                  {unreadCount} New
                </span>
              )}
            </div>
            <button
              onClick={onClose}
              className="text-[#8E8E93] hover:text-white p-1.5 rounded-lg hover:bg-[#18181A] transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {notifications.length === 0 ? (
            <div className="text-center py-16 text-[#71717A]">
              <Bell className="w-8 h-8 mx-auto mb-2 opacity-30 text-[#8E8E93]" />
              <p className="text-xs">No activity notifications</p>
            </div>
          ) : (
            <div className="space-y-2.5 flex-1 min-h-0 overflow-y-auto pr-1">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  onClick={() => markNotificationAsRead(n.id)}
                  className={`p-3 rounded-2xl border transition cursor-pointer ${
                    !n.read
                      ? 'bg-[#141416] border-[#2E2E34] shadow-md'
                      : 'bg-[#101012] border-[#202024] opacity-75'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <div className="mt-0.5 p-1.5 rounded-xl bg-[#1C1C1F] border border-[#26262B] shrink-0">
                      {getIcon(n.type)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <h4 className="text-white font-medium text-xs truncate">{n.title}</h4>
                        {!n.read && <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80] shrink-0" />}
                      </div>
                      <p className="text-[11px] text-[#A1A1AA] leading-relaxed mt-0.5">
                        {n.message}
                      </p>
                      <span className="text-[9px] text-[#71717A] mt-1 block">
                        {formatMadridTime(n.createdAt)} · {formatMadridDate(n.createdAt, { month: 'short', day: 'numeric', year: undefined })}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-[#242428] pt-3 flex justify-between items-center text-[11px] text-[#8E8E93]">
          <span>Indexa Alerts</span>
          <button
            onClick={() => notifications.forEach((n) => markNotificationAsRead(n.id))}
            className="text-[#EAEAEA] hover:text-white font-medium cursor-pointer transition"
          >
            Mark all read
          </button>
        </div>
      </div>
    </div>
  );
};
