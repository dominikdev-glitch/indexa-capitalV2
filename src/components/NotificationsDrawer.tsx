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
        return <ArrowUpRight className="w-4 h-4 text-sky-400" />;
      case 'investment':
        return <TrendingUp className="w-4 h-4 text-blue-400" />;
      case 'withdrawal':
        return <ArrowDownLeft className="w-4 h-4 text-amber-400" />;
      case 'maturity':
        return <CheckCircle2 className="w-4 h-4 text-sky-400" />;
      case 'security':
        return <ShieldAlert className="w-4 h-4 text-rose-400" />;
      default:
        return <Bell className="w-4 h-4 text-slate-400" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-black/60 backdrop-blur-sm flex justify-end">
      <div className="w-full max-w-sm bg-[#0F172A] border-l border-[#1E293B] h-full shadow-2xl flex flex-col justify-between p-4 text-xs font-mono animate-in slide-in-from-right duration-200">
        <div>
          <div className="flex items-center justify-between border-b border-[#1E293B] pb-3 mb-4">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-sky-400" />
              <h3 className="text-sm font-bold text-white font-mono uppercase tracking-wide">
                Financial Notifications
              </h3>
              {unreadCount > 0 && (
                <span className="bg-sky-500/20 text-sky-400 border border-sky-500/30 text-[10px] px-1.5 py-0.2 rounded font-bold">
                  {unreadCount} NEW
                </span>
              )}
            </div>
            <button onClick={onClose} className="text-slate-400 hover:text-white p-1">
              <X className="w-4 h-4" />
            </button>
          </div>

          {notifications.length === 0 ? (
            <div className="text-center py-12 text-slate-500 font-mono">
              <Bell className="w-8 h-8 mx-auto mb-2 opacity-30" />
              <p>No activity notifications</p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[calc(100vh-140px)] overflow-y-auto pr-1">
              {notifications.map((n) => (
                <div
                  key={n.id}
                  onClick={() => markNotificationAsRead(n.id)}
                  className={`p-3 rounded border transition cursor-pointer ${
                    !n.read
                      ? 'bg-[#0B0F17] border-sky-500/30 shadow-sm'
                      : 'bg-[#0B0F17]/50 border-[#1E293B] opacity-75'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <div className="mt-0.5 p-1 rounded bg-slate-800 shrink-0">
                      {getIcon(n.type)}
                    </div>
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <h4 className="text-white font-semibold text-[11px]">{n.title}</h4>
                        {!n.read && <span className="w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0" />}
                      </div>
                      <p className="text-[10px] text-slate-400 leading-relaxed mt-0.5">
                        {n.message}
                      </p>
                      <span className="text-[9px] text-slate-500 mt-1 block">
                        {new Date(n.createdAt).toLocaleTimeString()} · {new Date(n.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-[#1E293B] pt-3 flex justify-between items-center text-[10px] text-slate-400">
          <span>INDEXA Event Daemon</span>
          <button
            onClick={() => notifications.forEach((n) => markNotificationAsRead(n.id))}
            className="text-sky-400 hover:text-sky-300"
          >
            Mark all read
          </button>
        </div>
      </div>
    </div>
  );
};
