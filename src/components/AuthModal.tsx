import React, { useState, useEffect } from 'react';
import {
  X,
  Lock,
  ArrowRight,
  ShieldCheck,
  AlertTriangle,
  Mail,
  RefreshCw,
} from 'lucide-react';
import { useAuth, formatFirebaseAuthError } from '../context/AuthContext.tsx';
import { requestSignupEmailOtp } from '../services/emailNotifications.ts';
import { HumanCheckField, HumanCheckValue } from './HumanCheckField.tsx';
import { triggerHurrayEffect } from '../utils/celebration.ts';
import {
  normalizeReferralCode,
  resolveActiveReferralCode,
} from '../utils/referral.ts';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  initialMode?: 'login' | 'register';
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  initialMode = 'login',
}) => {
  const { signInWithEmail, signUpWithEmail } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>(() =>
    resolveActiveReferralCode() ? 'register' : initialMode
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [referralCode, setReferralCode] = useState<string>(() => resolveActiveReferralCode());
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [humanCheck, setHumanCheck] = useState<HumanCheckValue>({
    challengeToken: '',
    answer: '',
    honeypot: '',
    ready: false,
  });
  const [challengeRefresh, setChallengeRefresh] = useState(0);
  const [otpStep, setOtpStep] = useState<{
    active: boolean;
    otpToken: string;
    maskedEmail: string;
    cooldown: number;
  }>({ active: false, otpToken: '', maskedEmail: '', cooldown: 0 });
  const [otpCode, setOtpCode] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [resendingOtp, setResendingOtp] = useState(false);

  useEffect(() => {
    if (otpStep.cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setOtpStep((prev) =>
        prev.cooldown > 0 ? { ...prev, cooldown: prev.cooldown - 1 } : prev
      );
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpStep.cooldown]);

  if (!isOpen) return null;

  const handleResendOtp = async () => {
    if (resendingOtp || otpStep.cooldown > 0) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setResendingOtp(true);
    try {
      const res = await requestSignupEmailOtp({
        fullName: fullName.trim() || email.split('@')[0],
        email,
        password,
        previousOtpToken: otpStep.otpToken,
      });
      if (res.requiresEmailOtp && res.otpToken) {
        setOtpStep({
          active: true,
          otpToken: res.otpToken,
          maskedEmail: res.maskedEmail || email.trim(),
          cooldown: res.cooldownSeconds ?? 45,
        });
        setStatusMessage(`New code sent to ${res.maskedEmail || email.trim()}.`);
      }
    } catch (err) {
      setErrorMessage(formatFirebaseAuthError(err));
    } finally {
      setResendingOtp(false);
    }
  };

  const handleSubmitEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    if (mode === 'register' && !otpStep.active && !humanCheck.ready) {
      setErrorMessage('Please complete the human verification security check.');
      return;
    }
    if (mode === 'register' && otpStep.active) {
      const cleaned = otpCode.replace(/\D/g, '').slice(0, 6);
      if (cleaned.length !== 6) {
        setErrorMessage('Please enter the 6-digit verification code sent to your email.');
        return;
      }
    }

    setLoading(true);
    try {
      const resolvedName = fullName.trim() || email.split('@')[0];
      if (mode === 'login') {
        await signInWithEmail(email, password);
      } else if (!otpStep.active) {
        const otpRes = await requestSignupEmailOtp({
          fullName: resolvedName,
          email,
          password,
          challengeToken: humanCheck.challengeToken,
          challengeAnswer: humanCheck.answer,
          honeypot: humanCheck.honeypot,
        });

        if (otpRes.requiresEmailOtp && otpRes.otpToken) {
          setOtpStep({
            active: true,
            otpToken: otpRes.otpToken,
            maskedEmail: otpRes.maskedEmail || email.trim(),
            cooldown: otpRes.cooldownSeconds ?? 45,
          });
          setOtpCode('');
          setStatusMessage(
            `Enter the 6-digit verification code sent to ${otpRes.maskedEmail || email.trim()}.`
          );
          return;
        }

        await signUpWithEmail({
          fullName: resolvedName,
          email,
          password,
          referralCode: normalizeReferralCode(referralCode) || undefined,
          challengeToken: humanCheck.challengeToken,
          challengeAnswer: humanCheck.answer,
          honeypot: humanCheck.honeypot,
        });
      } else {
        await signUpWithEmail({
          fullName: resolvedName,
          email,
          password,
          referralCode: normalizeReferralCode(referralCode) || undefined,
          otpToken: otpStep.otpToken,
          otpCode: otpCode.replace(/\D/g, '').slice(0, 6),
        });
      }

      triggerHurrayEffect({
        badge: mode === 'login' ? 'Welcome Back' : 'Hurray! Account Ready',
        title: mode === 'login' ? 'Signed In Successfully' : 'Account Created',
        intensity: 'standard',
      });
      onSuccess();
      onClose();
    } catch (err) {
      setErrorMessage(formatFirebaseAuthError(err));
      if (mode === 'register' && !otpStep.active) {
        setChallengeRefresh((n) => n + 1);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-md bg-[#0D0D0F] border border-[#242428] rounded-3xl p-6 sm:p-7 shadow-2xl animate-in zoom-in-95 duration-150 text-[#F4F4F5]">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-xl bg-[#17171A] hover:bg-[#222226] text-[#A1A1AA] hover:text-white transition cursor-pointer"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2.5 mb-1">
          <img
            src="/logo.jpeg"
            alt="Indexa Capital"
            className="w-7 h-7 rounded-lg object-cover border border-[#2E2E34]"
          />
          <span className="text-xs uppercase tracking-wider text-[#A1A1AA] font-semibold">
            Indexa Capital
          </span>
        </div>

        <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight mt-1">
          {mode === 'login' ? 'Sign In' : 'Create Account'}
        </h2>
        <p className="text-xs text-[#8E8E93] mt-1">
          {mode === 'login'
            ? 'Sign in to check your balance, active plans, and payouts.'
            : 'Open your Indexa Capital account in under a minute.'}
        </p>

        {errorMessage && (
          <div className="mt-3.5 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMessage}</span>
          </div>
        )}

        {statusMessage && (
          <div className="mt-3.5 p-3 rounded-xl bg-[#18261E] border border-[#234A31] text-[#86EFAC] text-xs leading-relaxed">
            {statusMessage}
          </div>
        )}

        <form onSubmit={handleSubmitEmail} className="mt-5 space-y-3">
          {mode === 'register' && otpStep.active ? (
            <div className="space-y-3.5">
              <div className="p-3 rounded-xl bg-[#121215] border border-[#242428] text-xs text-[#D4D4D8] flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#4ADE80] shrink-0" />
                <span>
                  Code sent to <strong className="text-white">{otpStep.maskedEmail}</strong>
                </span>
              </div>

              <div>
                <label className="text-[11px] text-[#A1A1AA] font-medium block mb-1">
                  6-Digit Verification Code
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  autoFocus
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full bg-[#121215] border border-[#242428] focus:border-[#4ADE80] rounded-xl px-3.5 py-2.5 text-center text-xl font-mono font-bold tracking-[0.35em] text-white placeholder-[#3F3F46] focus:outline-none transition"
                />
              </div>

              <div className="flex items-center justify-between text-[11px]">
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={resendingOtp || otpStep.cooldown > 0}
                  className="inline-flex items-center gap-1 text-[#D4D4D8] hover:text-white disabled:text-[#71717A] cursor-pointer disabled:cursor-not-allowed"
                >
                  <RefreshCw className={`w-3 h-3 ${resendingOtp ? 'animate-spin' : ''}`} />
                  <span>
                    {otpStep.cooldown > 0 ? `Resend in ${otpStep.cooldown}s` : 'Resend Code'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOtpStep({ active: false, otpToken: '', maskedEmail: '', cooldown: 0 });
                    setOtpCode('');
                    setErrorMessage(null);
                    setStatusMessage(null);
                    setChallengeRefresh((n) => n + 1);
                  }}
                  className="text-[#A1A1AA] hover:text-white cursor-pointer"
                >
                  Change Email
                </button>
              </div>
            </div>
          ) : (
            <>
              {mode === 'register' && (
                <div>
                  <label className="text-[11px] text-[#A1A1AA] font-medium block mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alexander Vance"
                    className="w-full bg-[#121215] border border-[#242428] focus:border-white rounded-xl px-3.5 py-2 text-xs text-white placeholder-[#52525B] focus:outline-none transition"
                  />
                </div>
              )}

              <div>
                <label className="text-[11px] text-[#A1A1AA] font-medium block mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full bg-[#121215] border border-[#242428] focus:border-white rounded-xl px-3.5 py-2 text-xs text-white placeholder-[#52525B] focus:outline-none transition"
                />
              </div>

              <div>
                <label className="text-[11px] text-[#A1A1AA] font-medium block mb-1">
                  Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full bg-[#121215] border border-[#242428] focus:border-white rounded-xl px-3.5 py-2 text-xs text-white placeholder-[#52525B] focus:outline-none transition"
                />
              </div>

              {mode === 'register' && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] text-[#A1A1AA] font-medium">
                      Referral Code (Optional)
                    </label>
                    {referralCode && (
                      <span className="text-[10px] font-medium text-[#4ADE80]">
                        Code Applied
                      </span>
                    )}
                  </div>
                  <input
                    type="text"
                    maxLength={32}
                    value={referralCode}
                    onChange={(e) => setReferralCode(normalizeReferralCode(e.target.value))}
                    placeholder="Enter referral code if invited"
                    className="w-full bg-[#121215] border border-[#242428] focus:border-white rounded-xl px-3.5 py-2 text-xs font-mono uppercase text-white placeholder-[#52525B] focus:outline-none transition"
                  />
                </div>
              )}

              {mode === 'register' && (
                <HumanCheckField
                  compact
                  refreshSignal={challengeRefresh}
                  onChange={setHumanCheck}
                />
              )}
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-2 bg-[#EAEAEA] hover:bg-white text-[#111113] py-2.5 px-4 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-lg active:scale-[0.99]"
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                {mode === 'login'
                  ? 'Signing In...'
                  : otpStep.active
                    ? 'Verifying & Creating...'
                    : 'Sending Verification...'}
              </span>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" />
                <span>
                  {mode === 'login'
                    ? 'Sign In'
                    : otpStep.active
                      ? 'Verify & Create Account'
                      : 'Create Account'}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </form>

        <div className="mt-4 pt-3 border-t border-[#1F1F24] text-center text-xs text-[#8E8E93]">
          {mode === 'login' ? (
            <span>
              New to Indexa Capital?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setOtpStep({ active: false, otpToken: '', maskedEmail: '', cooldown: 0 });
                  setOtpCode('');
                  setErrorMessage(null);
                  setStatusMessage(null);
                }}
                className="text-white hover:underline font-semibold cursor-pointer"
              >
                Create Account
              </button>
            </span>
          ) : (
            <span>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setOtpStep({ active: false, otpToken: '', maskedEmail: '', cooldown: 0 });
                  setOtpCode('');
                  setErrorMessage(null);
                  setStatusMessage(null);
                }}
                className="text-white hover:underline font-semibold cursor-pointer"
              >
                Sign In
              </button>
            </span>
          )}
        </div>

        <div className="mt-4 flex items-center justify-center gap-1.5 text-[10px] text-[#71717A]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#4ADE80]" />
          <span>Private &amp; Safe Sign In</span>
        </div>
      </div>
    </div>
  );
};
