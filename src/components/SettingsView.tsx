import React, { useState, useEffect } from 'react';
import {
  Lock,
  Key,
  Bell,
  CheckCircle2,
  Smartphone,
  Save,
  ShieldCheck,
  AlertTriangle,
  KeyRound,
  Trash2,
  Mail,
} from 'lucide-react';
import { useAuth, formatFirebaseAuthError } from '../context/AuthContext.tsx';
import {
  generatePinSalt,
  hashPin,
  isValidPinFormat,
  resolveEffectivePinConfig,
  setDeviceLockFlag,
  verifyPinAgainstConfig,
} from '../utils/pinLock.ts';
import { triggerHurrayEffect } from '../utils/celebration.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import { LanguageSwitcher } from './LanguageSwitcher.tsx';

export const SettingsView: React.FC = () => {
  const { firebaseUser, userProfile, updatePinConfig, updateSecurityPreferences, sendPasswordReset } = useAuth();
  const uid = firebaseUser?.uid || userProfile?.uid || '';
  const userEmail = userProfile?.email || firebaseUser?.email || '';
  const activePinConfig = uid ? resolveEffectivePinConfig(uid, userProfile?.pinConfig) : null;

  const [twoFactorEnabled, setTwoFactorEnabled] = useState(true);
  const [autoLockMinutes, setAutoLockMinutes] = useState<string>(
    String(activePinConfig?.autoLockMinutes || 15)
  );
  const [notifyDailyRoi, setNotifyDailyRoi] = useState(true);
  const [notifyMaturity, setNotifyMaturity] = useState(true);
  const [notifySecurity, setNotifySecurity] = useState(true);
  const [defaultPayoutRail, setDefaultPayoutRail] = useState(
    userProfile?.defaultPayoutRail || 'USDT-TRC20'
  );
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Screen PIN state
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [pinBusy, setPinBusy] = useState(false);
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinSuccess, setPinSuccess] = useState<string | null>(null);

  // Password reset link state
  const [resetBusy, setResetBusy] = useState(false);
  const [resetMessage, setResetMessage] = useState<string | null>(null);
  const [resetError, setResetError] = useState<string | null>(null);

  useEffect(() => {
    if (activePinConfig?.autoLockMinutes) {
      setAutoLockMinutes(String(activePinConfig.autoLockMinutes));
    }
  }, [activePinConfig?.autoLockMinutes]);

  useEffect(() => {
    if (userProfile?.defaultPayoutRail) {
      setDefaultPayoutRail(userProfile.defaultPayoutRail);
    }
  }, [userProfile?.defaultPayoutRail]);

  const handleSaveSettings = async () => {
    try {
      const minutesNum = Math.max(5, Number(autoLockMinutes) || 15);
      await updateSecurityPreferences({ defaultPayoutRail });
      if (activePinConfig?.enabled) {
        await updatePinConfig({
          ...activePinConfig,
          autoLockMinutes: minutesNum,
          updatedAt: new Date().toISOString(),
        });
      }
      setSavedSuccess(true);
      triggerHurrayEffect({
        badge: 'Hurray! Settings Saved',
        title: 'Your Settings Have Been Saved',
        subtitle: `Default payout: ${defaultPayoutRail}${activePinConfig?.enabled ? ` · Screen lock: ${minutesNum} mins` : ''}.`,
        intensity: 'subtle',
      });
      setTimeout(() => setSavedSuccess(false), 2500);
    } catch (err: any) {
      setPinError(err.message || 'Could not save your settings. Please try again.');
    }
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    setPinSuccess(null);

    if (!uid) return;

    if (activePinConfig?.enabled) {
      if (!isValidPinFormat(currentPin)) {
        setPinError('Enter your current 4–6 number PIN first.');
        return;
      }
      const matches = await verifyPinAgainstConfig(currentPin, activePinConfig);
      if (!matches) {
        setPinError('Your current PIN is wrong. Please check and try again.');
        return;
      }
    }

    if (!isValidPinFormat(newPin)) {
      setPinError('Your new PIN must be 4 to 6 numbers.');
      return;
    }

    if (newPin !== confirmPin) {
      setPinError('The two PINs do not match.');
      return;
    }

    setPinBusy(true);
    try {
      const salt = generatePinSalt();
      const hash = await hashPin(newPin, salt);
      const minutesNum = Math.max(5, Number(autoLockMinutes) || 15);

      await updatePinConfig({
        enabled: true,
        hash,
        salt,
        autoLockMinutes: minutesNum,
        updatedAt: new Date().toISOString(),
      });

      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      setPinSuccess(
        `PIN ${activePinConfig?.enabled ? 'updated' : 'turned on'}. Your screen will lock after ${minutesNum} minutes with no activity.`
      );

      triggerHurrayEffect({
        badge: 'Hurray! PIN Turned On',
        title: 'Your Screen Lock PIN Is Ready',
        subtitle: `The app will lock after ${minutesNum} minutes if you step away.`,
        intensity: 'standard',
      });
    } catch (err: any) {
      setPinError(err.message || 'Could not save your PIN. Please try again.');
    } finally {
      setPinBusy(false);
    }
  };

  const handleDisablePin = async () => {
    setPinError(null);
    setPinSuccess(null);
    if (!uid || !activePinConfig?.enabled) return;

    if (!isValidPinFormat(currentPin)) {
      setPinError('Enter your current PIN above before turning off your PIN lock.');
      return;
    }
    const matches = await verifyPinAgainstConfig(currentPin, activePinConfig);
    if (!matches) {
      setPinError('Your current PIN is wrong.');
      return;
    }

    setPinBusy(true);
    try {
      await updatePinConfig(null);
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
      setPinSuccess('Screen PIN lock has been turned off.');
    } catch (err: any) {
      setPinError(err.message || 'Could not turn off your PIN.');
    } finally {
      setPinBusy(false);
    }
  };

  const handleLockNow = () => {
    if (!uid || !activePinConfig?.enabled) return;
    setDeviceLockFlag(uid, true);
    window.dispatchEvent(new CustomEvent('indexa:lock-now'));
  };

  const handleSendPasswordReset = async () => {
    if (!userEmail) {
      setResetError('No email address found on this account.');
      return;
    }
    setResetBusy(true);
    setResetError(null);
    setResetMessage(null);
    try {
      await sendPasswordReset(userEmail);
      setResetMessage(`We sent a password change link to ${userEmail}. Check your email inbox.`);
      triggerHurrayEffect({
        badge: 'Email Sent',
        title: 'Password Reset Link Sent',
        subtitle: `Check ${userEmail} to pick a new password.`,
        intensity: 'subtle',
      });
    } catch (err) {
      setResetError(formatFirebaseAuthError(err));
    } finally {
      setResetBusy(false);
    }
  };

  return (
    <div className="h-full flex flex-col overflow-hidden gap-3 animate-in fade-in duration-200">
      {/* Top Header */}
      <div className="bg-[#141416] border border-[#242428] rounded-xl p-3 sm:p-4 shrink-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#EAEAEA]" />
              <h1 className="text-base sm:text-lg font-bold text-white tracking-tight">
                Security &amp; Password
              </h1>
              <span className="text-[10px] text-[#4ADE80] bg-[#18261E] border border-[#234A31] px-2 py-0.5 rounded-full font-semibold">
                {activePinConfig?.enabled ? 'PIN Lock On' : 'Always Signed In'}
              </span>
            </div>
            <p className="text-[11px] text-[#8E8E93] mt-0.5">
              Set a screen lock PIN, change your password, and pick your default payout method.
            </p>
          </div>

          <button
            type="button"
            onClick={handleSaveSettings}
            className="text-xs bg-[#EAEAEA] hover:bg-white text-[#111113] px-3.5 py-2 rounded-xl transition flex items-center gap-1.5 font-semibold shadow-sm cursor-pointer self-start sm:self-auto"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savedSuccess ? 'Saved ✓' : 'Save Changes'}</span>
          </button>
        </div>
      </div>

      {/* Settings Grid */}
      <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-2 gap-3 overflow-y-auto pb-4">
        {/* Screen Lock PIN */}
        <div className="bg-[#141416] border border-[#242428] rounded-xl p-4 space-y-3.5">
          <div className="flex items-center justify-between border-b border-[#242428] pb-2">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[#4ADE80]" />
              <h3 className="text-xs font-bold text-white uppercase">
                Screen Lock PIN (4–6 Numbers)
              </h3>
            </div>
            {activePinConfig?.enabled && (
              <button
                type="button"
                onClick={handleLockNow}
                className="text-[11px] bg-[#1C1C22] hover:bg-[#27272F] text-[#EAEAEA] border border-[#2E2E36] px-2.5 py-1 rounded-lg transition cursor-pointer inline-flex items-center gap-1 font-medium"
              >
                <Lock className="w-3 h-3 text-[#4ADE80]" />
                <span>Lock Screen</span>
              </button>
            )}
          </div>

          <div className="p-3 rounded-xl bg-[#101012] border border-[#242428] flex items-start gap-2.5">
            <ShieldCheck className={`w-4 h-4 shrink-0 mt-0.5 ${activePinConfig?.enabled ? 'text-[#4ADE80]' : 'text-[#8E8E93]'}`} />
            <div className="text-[11px] text-[#A1A1AA]">
              {activePinConfig?.enabled ? (
                <span>
                  <strong className="text-white">PIN Lock is On:</strong> You stay signed in on this device, and the app asks for your PIN after{' '}
                  <strong className="text-[#4ADE80]">{autoLockMinutes} minutes</strong> with no activity.
                </span>
              ) : (
                <span>
                  <strong className="text-white">No PIN Set Yet:</strong> Pick a 4–6 number PIN below so nobody else can open your wallet if you leave your screen open for {autoLockMinutes} minutes.
                </span>
              )}
            </div>
          </div>

          <form onSubmit={handleSavePin} className="space-y-2.5">
            {activePinConfig?.enabled && (
              <div>
                <label className="text-[11px] text-[#D4D4D8] block mb-1">Current PIN</label>
                <input
                  type="password"
                  inputMode="numeric"
                  pattern="\d*"
                  maxLength={6}
                  value={currentPin}
                  onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter your current PIN"
                  className="w-full bg-[#101012] border border-[#242428] focus:border-white rounded-xl px-3 py-2 text-xs text-white tracking-widest focus:outline-none"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="text-[11px] text-[#D4D4D8] block mb-1">
                  {activePinConfig?.enabled ? 'New PIN (4–6 numbers)' : 'Create PIN (4–6 numbers)'}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  pattern="\d*"
                  maxLength={6}
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••"
                  className="w-full bg-[#101012] border border-[#242428] focus:border-white rounded-xl px-3 py-2 text-xs text-white tracking-widest focus:outline-none"
                />
              </div>
              <div>
                <label className="text-[11px] text-[#D4D4D8] block mb-1">Confirm PIN</label>
                <input
                  type="password"
                  inputMode="numeric"
                  pattern="\d*"
                  maxLength={6}
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••"
                  className="w-full bg-[#101012] border border-[#242428] focus:border-white rounded-xl px-3 py-2 text-xs text-white tracking-widest focus:outline-none"
                />
              </div>
            </div>

            {pinError && (
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-[11px] flex items-center gap-2">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{pinError}</span>
              </div>
            )}

            {pinSuccess && (
              <div className="p-2.5 rounded-xl bg-[#18261E] border border-[#234A31] text-[#4ADE80] text-[11px] flex items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>{pinSuccess}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={pinBusy || !newPin || !confirmPin}
                className="flex-1 bg-[#EAEAEA] hover:bg-white disabled:opacity-40 text-[#111113] font-semibold py-2 px-3 rounded-xl text-xs transition cursor-pointer"
              >
                {pinBusy
                  ? 'Saving PIN...'
                  : activePinConfig?.enabled
                  ? 'Save New PIN'
                  : 'Turn On PIN'}
              </button>

              {activePinConfig?.enabled && (
                <button
                  type="button"
                  disabled={pinBusy}
                  onClick={handleDisablePin}
                  className="bg-rose-500/10 hover:bg-rose-500/20 text-[#F87171] border border-rose-500/30 font-medium py-2 px-3 rounded-xl text-xs transition cursor-pointer inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Turn Off</span>
                </button>
              )}
            </div>
          </form>

          {/* Auto-Lock Timer */}
          <div className="p-3 rounded-xl bg-[#101012] border border-[#242428] space-y-1.5">
            <label className="text-xs font-bold text-white block">
              Lock Screen After
            </label>
            <p className="text-[10px] text-[#8E8E93]">
              Ask for your PIN if you haven&apos;t touched the screen for this long (you stay signed in)
            </p>
            <select
              value={autoLockMinutes}
              onChange={(e) => setAutoLockMinutes(e.target.value)}
              className="w-full bg-[#141416] border border-[#242428] rounded-lg p-2 text-xs text-white focus:outline-none focus:border-white"
            >
              <option value="5">5 Minutes</option>
              <option value="15">15 Minutes (Recommended)</option>
              <option value="30">30 Minutes</option>
              <option value="60">60 Minutes</option>
            </select>
          </div>
        </div>

        {/* Password, Stay Signed In & Payout Settings */}
        <div className="bg-[#141416] border border-[#242428] rounded-xl p-4 space-y-3.5">
          <div className="flex items-center gap-2 border-b border-[#242428] pb-2">
            <Key className="w-4 h-4 text-[#EAEAEA]" />
            <h3 className="text-xs font-bold text-white uppercase">
              Password, Device &amp; Payouts
            </h3>
          </div>

          {/* Change Password */}
          <div className="p-3 rounded-xl bg-[#101012] border border-[#242428] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#EAEAEA]" />
                <span className="text-xs font-bold text-white">Change Account Password</span>
              </div>
            </div>
            <p className="text-[10px] text-[#8E8E93] leading-relaxed">
              We will send a reset link to <strong className="text-white">{userEmail || 'your email'}</strong> so you can pick a new password.
            </p>
            {resetError && (
              <div className="p-2 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-[11px]">
                {resetError}
              </div>
            )}
            {resetMessage && (
              <div className="p-2 rounded-lg bg-[#18261E] border border-[#234A31] text-[#4ADE80] text-[11px]">
                {resetMessage}
              </div>
            )}
            <button
              type="button"
              disabled={resetBusy || !userEmail}
              onClick={handleSendPasswordReset}
              className="w-full sm:w-auto text-xs bg-[#1C1C22] hover:bg-[#27272F] disabled:opacity-40 text-white border border-[#2E2E36] px-3.5 py-2 rounded-xl font-medium transition cursor-pointer"
            >
              {resetBusy ? 'Sending Email...' : 'Send Password Reset Email'}
            </button>
          </div>

          <div className="p-3 rounded-xl bg-[#101012] border border-[#242428] space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[#4ADE80]" />
                <span className="text-xs font-bold text-white">Stay Signed In</span>
              </div>
              <span className="text-[10px] text-[#4ADE80] font-semibold">Always Signed In</span>
            </div>
            <p className="text-[10px] text-[#8E8E93] leading-relaxed">
              Your account stays signed in on this phone or computer even after closing the app, until you tap Sign Out.
            </p>
            <PWAInstallButton variant="full" />
          </div>

          <div className="p-3 rounded-xl bg-[#101012] border border-[#242428] space-y-1.5">
            <label className="text-xs font-bold text-white block">
              Display Language (Translator)
            </label>
            <p className="text-[10px] text-[#8E8E93]">
              Translate the entire platform into your preferred language
            </p>
            <LanguageSwitcher variant="full" align="left" />
          </div>

          <div className="p-3 rounded-xl bg-[#101012] border border-[#242428] space-y-1.5">
            <label className="text-xs font-bold text-white block">
              Default Payout Method
            </label>
            <p className="text-[10px] text-[#8E8E93]">
              Where you want your withdrawals sent by default
            </p>
            <select
              value={defaultPayoutRail}
              onChange={(e) => setDefaultPayoutRail(e.target.value)}
              className="w-full bg-[#141416] border border-[#242428] rounded-lg p-2 text-xs text-white focus:outline-none focus:border-white"
            >
              <option value="USDT-TRC20">Tether USDT (Tron TRC20) - Fast &amp; Low Fee</option>
              <option value="BTC">Bitcoin (Bitcoin Native)</option>
              <option value="USDT-ERC20">Tether USDT (Ethereum ERC20)</option>
              <option value="ETH">Ethereum (Ethereum Mainnet ERC20)</option>
              <option value="SOL">Solana (Solana Mainnet)</option>
              <option value="TRX">Tron (Tron Network)</option>
              <option value="DOGE">Dogecoin (Dogecoin Network)</option>
            </select>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-[#101012] border border-[#242428]">
            <div>
              <span className="text-xs font-bold text-white block">Extra Withdrawal Check</span>
              <span className="text-[10px] text-[#8E8E93] block mt-0.5">
                Double-check every withdrawal before it is sent
              </span>
            </div>
            <button
              type="button"
              onClick={() => setTwoFactorEnabled(!twoFactorEnabled)}
              className={`w-11 h-6 flex items-center rounded-full p-1 transition cursor-pointer ${
                twoFactorEnabled ? 'bg-[#EAEAEA] text-[#111113] justify-end' : 'bg-slate-700 justify-start'
              }`}
            >
              <div className="w-4 h-4 rounded-full bg-white shadow-md" />
            </button>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-[#101012] border border-[#242428]">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#8E8E93]" />
              <div>
                <span className="text-xs font-bold text-white block">Money &amp; Plan Alerts</span>
                <span className="text-[10px] text-[#8E8E93] block">
                  Get updates for daily earnings, finished plans, and deposits
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const next = !(notifyDailyRoi && notifyMaturity && notifySecurity);
                setNotifyDailyRoi(next);
                setNotifyMaturity(next);
                setNotifySecurity(next);
              }}
              className={`w-11 h-6 flex items-center rounded-full p-1 transition cursor-pointer ${
                notifyDailyRoi && notifyMaturity && notifySecurity
                  ? 'bg-[#EAEAEA] text-[#111113] justify-end'
                  : 'bg-slate-700 justify-start'
              }`}
            >
              <div className="w-4 h-4 rounded-full bg-white shadow-md" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
