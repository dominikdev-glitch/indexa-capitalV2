import React, { useState, useEffect } from 'react';
import { ShieldCheck, Mail, AlertTriangle, LogOut, RefreshCw, ArrowRight } from 'lucide-react';

interface DeviceVerificationOverlayProps {
  maskedEmail?: string;
  userEmail?: string;
  detectedIp?: string;
  initialCooldownSeconds?: number;
  onVerify: (otpCode: string) => Promise<void>;
  onResend: () => Promise<number>;
  onSignOut: () => Promise<void>;
}

export const DeviceVerificationOverlay: React.FC<DeviceVerificationOverlayProps> = ({
  maskedEmail,
  userEmail,
  detectedIp,
  initialCooldownSeconds = 45,
  onVerify,
  onResend,
  onSignOut,
}) => {
  const [otpCode, setOtpCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(initialCooldownSeconds);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    setCooldown(initialCooldownSeconds);
  }, [initialCooldownSeconds]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = otpCode.replace(/\D/g, '').slice(0, 6);
    if (cleaned.length !== 6) {
      setError('Please enter the 6-digit verification code sent to your email.');
      return;
    }
    setError(null);
    setStatus(null);
    setSubmitting(true);
    try {
      await onVerify(cleaned);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Incorrect verification code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (resending || cooldown > 0) return;
    setError(null);
    setStatus(null);
    setResending(true);
    try {
      const nextCooldown = await onResend();
      setCooldown(nextCooldown || 45);
      setStatus('A fresh 6-digit verification code has been sent to your email.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not resend verification code.');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[95] bg-[#000000]/95 backdrop-blur-xl flex items-center justify-center p-4 font-sans text-[#F4F4F5] pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)]">
      <div className="w-full max-w-md bg-[#0E0E11] border border-[#242428] rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#18261E] border border-[#234A31] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-[#4ADE80]" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white tracking-tight">
                Verify New Device
              </h1>
              <p className="text-xs text-[#8E8E93] mt-0.5">
                Security check for unrecognized device sign-in
              </p>
            </div>
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-[#141418] border border-[#222228] space-y-2 text-xs">
          <div className="flex items-center gap-2 text-[#D4D4D8]">
            <Mail className="w-4 h-4 text-[#4ADE80] shrink-0" />
            <span>
              We sent a 6-digit security code to{' '}
              <strong className="text-white">{maskedEmail || userEmail || 'your email'}</strong>.
            </span>
          </div>
          {detectedIp && (
            <div className="flex items-center justify-between text-[11px] text-[#8E8E93] pt-1 border-t border-[#1F1F26]">
              <span>Detected Network IP</span>
              <span className="font-mono text-[#D4D4D8]">{detectedIp}</span>
            </div>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs flex items-start gap-2 leading-relaxed"
          >
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {status && (
          <div
            role="status"
            className="p-3 rounded-xl bg-[#18261E] border border-[#234A31] text-[#86EFAC] text-xs leading-relaxed"
          >
            {status}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="device-otp-input"
              className="text-xs text-[#D4D4D8] font-medium block mb-1.5"
            >
              6-Digit Verification Code
            </label>
            <input
              id="device-otp-input"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              autoFocus
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              className="w-full min-h-[50px] bg-[#121216] border border-[#26262C] focus:border-[#4ADE80] rounded-xl px-4 py-2.5 text-center text-2xl font-mono font-bold tracking-[0.35em] text-white placeholder-[#3F3F46] focus:outline-none transition"
            />
          </div>

          <button
            type="submit"
            disabled={submitting || otpCode.length !== 6}
            className="w-full min-h-[44px] bg-[#EAEAEA] hover:bg-white disabled:opacity-60 text-[#0A0A0B] py-2.5 px-4 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-lg"
          >
            {submitting ? (
              <>
                <span className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                <span>Verifying...</span>
              </>
            ) : (
              <>
                <span>Verify &amp; Trust This Device</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </form>

        <div className="pt-3 border-t border-[#1F1F24] flex items-center justify-between gap-3 text-xs">
          <button
            type="button"
            onClick={handleResend}
            disabled={resending || cooldown > 0}
            className="inline-flex items-center gap-1.5 text-[#D4D4D8] hover:text-white disabled:text-[#71717A] transition cursor-pointer disabled:cursor-not-allowed"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
            <span>
              {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend Code'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSignOut()}
            className="inline-flex items-center gap-1.5 text-[#A1A1AA] hover:text-rose-300 transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
};
