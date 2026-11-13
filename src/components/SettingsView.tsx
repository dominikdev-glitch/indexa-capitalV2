import React, { useState } from 'react';
import {
  Lock,
  Key,
  ShieldAlert,
  Bell,
  Eye,
  CheckCircle2,
  Sliders,
  Smartphone,
  Save,
  Zap,
} from 'lucide-react';
import confetti from 'canvas-confetti';

export const SettingsView: React.FC = () => {
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(true);
  const [autoLockMinutes, setAutoLockMinutes] = useState('15');
  const [notifyDailyRoi, setNotifyDailyRoi] = useState(true);
  const [notifyMaturity, setNotifyMaturity] = useState(true);
  const [notifySecurity, setNotifySecurity] = useState(true);
  const [defaultPayoutRail, setDefaultPayoutRail] = useState('USDT-TRC20');
  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleSaveSettings = () => {
    setSavedSuccess(true);
    confetti({
      particleCount: 40,
      spread: 50,
      origin: { y: 0.6 },
    });
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  return (
    <div className="h-full flex flex-col overflow-hidden gap-3 animate-in fade-in duration-200">
      {/* Top Header */}
      <div className="bg-[#141416] border border-[#242428] rounded-lg p-3 sm:p-4 shrink-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#EAEAEA]" />
              <h1 className="text-base sm:text-lg font-bold text-white  tracking-tight">
                Account Security & Preferences
              </h1>
              <span className="text-[10px]  text-[#EAEAEA] bg-[#222226] border border-[#2E2E34] px-1.5 py-0.2 rounded font-semibold">
                High Security Zone
              </span>
            </div>
            <p className="text-[11px] text-[#8E8E93]  mt-0.5">
              Two-factor authentication, payout configurations, and security policies for Indexacapitaltrades.com.
            </p>
          </div>

          <button
            onClick={handleSaveSettings}
            className="text-xs  bg-[#EAEAEA] text-[#111113] hover:bg-sky-500 text-white px-3.5 py-1.5 rounded transition flex items-center gap-1.5 font-semibold shadow-sm"
          >
            <Save className="w-3.5 h-3.5" />
            {savedSuccess ? 'Saved ✓' : 'Save Changes'}
          </button>
        </div>
      </div>

      {/* Settings Grid - Fits in Viewport */}
      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 gap-3 overflow-y-auto">
        {/* Security & Authentication */}
        <div className="bg-[#141416] border border-[#242428] rounded-lg p-4 space-y-3.5">
          <div className="flex items-center gap-2 border-b border-[#242428] pb-2">
            <Key className="w-4 h-4 text-[#EAEAEA]" />
            <h3 className="text-xs font-bold text-white  uppercase">
              Authentication & Vault Defense
            </h3>
          </div>

          <div className="flex items-center justify-between p-3 rounded bg-[#101012] border border-[#242428]">
            <div>
              <span className="text-xs font-bold text-white block">Two-Factor Authentication (2FA)</span>
              <span className="text-[10px] text-[#8E8E93] block mt-0.5">
                Require TOTP authenticator code on all withdrawal orders
              </span>
            </div>
            <button
              onClick={() => setTwoFactorEnabled(!twoFactorEnabled)}
              className={`w-11 h-6 flex items-center rounded-full p-1 transition ${
                twoFactorEnabled ? 'bg-[#EAEAEA] text-[#111113] justify-end' : 'bg-slate-700 justify-start'
              }`}
            >
              <div className="w-4 h-4 rounded-full bg-white shadow-md" />
            </button>
          </div>

          <div className="p-3 rounded bg-[#101012] border border-[#242428] space-y-1.5">
            <label className="text-xs font-bold text-white block">
              Inactivity Session Timeout
            </label>
            <p className="text-[10px] text-[#8E8E93]">
              Automatically lock the interface after a period of user inactivity
            </p>
            <select
              value={autoLockMinutes}
              onChange={(e) => setAutoLockMinutes(e.target.value)}
              className="w-full bg-[#141416] border border-[#242428] rounded p-2 text-xs text-white  focus:outline-none focus:border-white"
            >
              <option value="5">5 Minutes (Maximum Security)</option>
              <option value="15">15 Minutes (Recommended)</option>
              <option value="30">30 Minutes</option>
              <option value="60">60 Minutes</option>
            </select>
          </div>

          <div className="p-3 rounded bg-[#101012] border border-[#242428] space-y-1.5">
            <label className="text-xs font-bold text-white block">
              Preferred Payout Network
            </label>
            <p className="text-[10px] text-[#8E8E93]">
              Default cryptocurrency rail for daily 5% earnings and principal returns
            </p>
            <select
              value={defaultPayoutRail}
              onChange={(e) => setDefaultPayoutRail(e.target.value)}
              className="w-full bg-[#141416] border border-[#242428] rounded p-2 text-xs text-white  focus:outline-none focus:border-white"
            >
              <option value="USDT-TRC20">USDT (Tron TRC20) - Instant / Lowest Fees</option>
              <option value="BTC">Bitcoin (BTC) - Native SegWit</option>
              <option value="USDT-ERC20">USDT (Ethereum ERC20)</option>
              <option value="ETH">Ethereum (ETH)</option>
              <option value="SOL">Solana (SOL)</option>
              <option value="TRX">Tron (TRX)</option>
              <option value="DOGE">Dogecoin (DOGE)</option>
            </select>
          </div>
        </div>

        {/* Notifications & Engine Alerts */}
        <div className="bg-[#141416] border border-[#242428] rounded-lg p-4 space-y-3.5">
          <div className="flex items-center gap-2 border-b border-[#242428] pb-2">
            <Bell className="w-4 h-4 text-[#EAEAEA]" />
            <h3 className="text-xs font-bold text-white  uppercase">
              Financial Alert Dispatch
            </h3>
          </div>

          <div className="flex items-center justify-between p-3 rounded bg-[#101012] border border-[#242428]">
            <div>
              <span className="text-xs font-bold text-white block">Daily 5% ROI Credit Alerts</span>
              <span className="text-[10px] text-[#8E8E93] block mt-0.5">
                Instant notification when your daily profit is credited
              </span>
            </div>
            <button
              onClick={() => setNotifyDailyRoi(!notifyDailyRoi)}
              className={`w-11 h-6 flex items-center rounded-full p-1 transition ${
                notifyDailyRoi ? 'bg-[#EAEAEA] text-[#111113] justify-end' : 'bg-slate-700 justify-start'
              }`}
            >
              <div className="w-4 h-4 rounded-full bg-white shadow-md" />
            </button>
          </div>

          <div className="flex items-center justify-between p-3 rounded bg-[#101012] border border-[#242428]">
            <div>
              <span className="text-xs font-bold text-white block">Contract Maturity & Principal Refunds</span>
              <span className="text-[10px] text-[#8E8E93] block mt-0.5">
                Alerts upon completion of 10, 20, 30, or 40-day cycles
              </span>
            </div>
            <button
              onClick={() => setNotifyMaturity(!notifyMaturity)}
              className={`w-11 h-6 flex items-center rounded-full p-1 transition ${
                notifyMaturity ? 'bg-[#EAEAEA] text-[#111113] justify-end' : 'bg-slate-700 justify-start'
              }`}
            >
              <div className="w-4 h-4 rounded-full bg-white shadow-md" />
            </button>
          </div>

          <div className="flex items-center justify-between p-3 rounded bg-[#101012] border border-[#242428]">
            <div>
              <span className="text-xs font-bold text-white block">Custody & On-Chain Security</span>
              <span className="text-[10px] text-[#8E8E93] block mt-0.5">
                Deposit verification webhooks & withdrawal authorization notices
              </span>
            </div>
            <button
              onClick={() => setNotifySecurity(!notifySecurity)}
              className={`w-11 h-6 flex items-center rounded-full p-1 transition ${
                notifySecurity ? 'bg-[#EAEAEA] text-[#111113] justify-end' : 'bg-slate-700 justify-start'
              }`}
            >
              <div className="w-4 h-4 rounded-full bg-white shadow-md" />
            </button>
          </div>

          <div className="p-3 bg-[#222226] border border-[#2E2E34] rounded text-[11px] text-white  flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#EAEAEA]" />
            <span>
              All transactions are cryptographically signed and recorded on the Indexa Capital ledger.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
