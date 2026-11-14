import React, { useState, useEffect, useCallback } from 'react';
import { Lock, Delete, LogOut, AlertTriangle, ShieldCheck } from 'lucide-react';
import { UserPinConfig } from '../types/index.ts';
import { verifyPinAgainstConfig } from '../utils/pinLock.ts';

interface PinLockOverlayProps {
  userEmail?: string;
  userName?: string;
  pinConfig: UserPinConfig;
  onUnlock: () => void;
  onSignOut: () => Promise<void>;
}

export const PinLockOverlay: React.FC<PinLockOverlayProps> = ({
  userEmail,
  userName,
  pinConfig,
  onUnlock,
  onSignOut,
}) => {
  const [pinInput, setPinInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState<number>(0);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [verifying, setVerifying] = useState(false);

  const maxDigits = 6;

  useEffect(() => {
    if (!cooldownUntil) {
      setCooldownSeconds(0);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
      setCooldownSeconds(rem);
      if (rem === 0) {
        setCooldownUntil(0);
        setError(null);
      }
    };
    tick();
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
  }, [cooldownUntil]);

  const attemptVerify = useCallback(
    async (candidate: string) => {
      if (verifying || cooldownSeconds > 0) return;
      if (candidate.length < 4) return;
      setVerifying(true);
      try {
        const ok = await verifyPinAgainstConfig(candidate, pinConfig);
        if (ok) {
          setPinInput('');
          setFailedAttempts(0);
          setError(null);
          onUnlock();
        } else if (candidate.length >= 4) {
          const nextFails = failedAttempts + 1;
          setFailedAttempts(nextFails);
          setPinInput('');
          if (nextFails >= 5) {
            setCooldownUntil(Date.now() + 30_000);
            setError('Too many wrong PINs. Wait 30 seconds or sign out.');
          } else {
            setError(`Wrong PIN (${5 - nextFails} tries left)`);
          }
        }
      } finally {
        setVerifying(false);
      }
    },
    [verifying, cooldownSeconds, pinConfig, failedAttempts, onUnlock]
  );

  const handleDigit = useCallback(
    (d: string) => {
      if (cooldownSeconds > 0 || verifying) return;
      setError(null);
      setPinInput((prev) => {
        if (prev.length >= maxDigits) return prev;
        return prev + d;
      });
    },
    [cooldownSeconds, verifying]
  );

  const handleBackspace = useCallback(() => {
    if (verifying) return;
    setError(null);
    setPinInput((prev) => prev.slice(0, -1));
  }, [verifying]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Enter' && pinInput.length >= 4) {
        e.preventDefault();
        attemptVerify(pinInput);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleDigit, handleBackspace, attemptVerify, pinInput]);

  return (
    <div className="fixed inset-0 z-[110] bg-[#070709]/98 backdrop-blur-2xl flex items-center justify-center px-4 pt-[calc(1rem+env(safe-area-inset-top,0px))] pb-[calc(1rem+env(safe-area-inset-bottom,0px))] select-none overflow-y-auto">
      <div className="w-full max-w-sm bg-[#121215] border border-[#24242A] rounded-3xl p-6 sm:p-7 shadow-2xl space-y-5">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-2xl bg-[#1A1A20] border border-[#2E2E36] flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5 text-[#4ADE80]" />
          </div>
          <div>
            <span className="text-[10px] uppercase tracking-widest text-[#4ADE80] font-semibold block">
              Screen Locked
            </span>
            <h2 className="text-lg font-bold text-white tracking-tight mt-0.5">
              Enter Your PIN
            </h2>
            <p className="text-xs text-[#8E8E93] mt-0.5 truncate">
              {userName || 'Investor'} {userEmail ? `· ${userEmail}` : ''}
            </p>
          </div>
        </div>

        {/* PIN Dot Indicators */}
        <div className="flex items-center justify-center gap-3 py-2">
          {Array.from({ length: maxDigits }).map((_, idx) => {
            const filled = idx < pinInput.length;
            return (
              <div
                key={idx}
                className={`w-3.5 h-3.5 rounded-full border transition-all duration-150 ${
                  filled
                    ? 'bg-white border-white scale-110 shadow-sm shadow-white/30'
                    : idx < 4
                    ? 'bg-[#18181D] border-[#383842]'
                    : 'bg-[#121215] border-[#26262E] opacity-60'
                }`}
              />
            );
          })}
        </div>

        {/* Error / Cooldown */}
        {error && (
          <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-[11px] flex items-center gap-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{cooldownSeconds > 0 ? `Locked for ${cooldownSeconds}s due to failed attempts.` : error}</span>
          </div>
        )}

        {/* Numeric Keypad */}
        <div className="grid grid-cols-3 gap-2.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              disabled={cooldownSeconds > 0 || verifying}
              onClick={() => handleDigit(digit)}
              className="h-12 rounded-2xl bg-[#18181C] hover:bg-[#222228] active:scale-95 border border-[#26262E] text-white text-lg font-semibold transition cursor-pointer disabled:opacity-40"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            disabled={verifying}
            onClick={handleBackspace}
            className="h-12 rounded-2xl bg-[#141417] hover:bg-[#1E1E24] active:scale-95 border border-[#222228] text-[#A1A1AA] hover:text-white flex items-center justify-center transition cursor-pointer"
            aria-label="Backspace"
          >
            <Delete className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={cooldownSeconds > 0 || verifying}
            onClick={() => handleDigit('0')}
            className="h-12 rounded-2xl bg-[#18181C] hover:bg-[#222228] active:scale-95 border border-[#26262E] text-white text-lg font-semibold transition cursor-pointer disabled:opacity-40"
          >
            0
          </button>
          <button
            type="button"
            disabled={pinInput.length < 4 || cooldownSeconds > 0 || verifying}
            onClick={() => attemptVerify(pinInput)}
            className="h-12 rounded-2xl bg-[#EAEAEA] hover:bg-white active:scale-95 disabled:opacity-35 disabled:cursor-not-allowed text-[#0A0A0B] text-xs font-bold flex items-center justify-center gap-1 transition cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Unlock</span>
          </button>
        </div>

        {/* Footer Actions */}
        <div className="pt-2 border-t border-[#1E1E24] flex items-center justify-between text-[11px]">
          <span className="text-[#71717A]">Locks after {pinConfig.autoLockMinutes || 15} mins away</span>
          <button
            type="button"
            onClick={() => onSignOut()}
            className="text-rose-400 hover:text-rose-300 font-medium inline-flex items-center gap-1 cursor-pointer"
          >
            <LogOut className="w-3 h-3" />
            <span>Forgot PIN? Sign out</span>
          </button>
        </div>
      </div>
    </div>
  );
};
