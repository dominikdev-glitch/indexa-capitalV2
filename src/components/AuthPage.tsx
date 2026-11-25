import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Lock,
  Eye,
  EyeOff,
  AlertTriangle,
  CheckCircle2,
  ShieldCheck,
  Mail,
  RefreshCw,
} from 'lucide-react';
import { useAuth, formatFirebaseAuthError } from '../context/AuthContext.tsx';
import { requestSignupEmailOtp } from '../services/emailNotifications.ts';
import { HumanCheckField, HumanCheckValue } from './HumanCheckField.tsx';
import { LanguageSwitcher } from './LanguageSwitcher.tsx';
import { triggerHurrayEffect } from '../utils/celebration.ts';
import {
  extractReferralCodeFromUrl,
  normalizeReferralCode,
  resolveActiveReferralCode,
  savePendingReferralCode,
} from '../utils/referral.ts';

export type AuthMode = 'login' | 'register' | 'reset';

interface AuthPageProps {
  initialMode?: AuthMode;
  initialReferralCode?: string;
  onSuccess: () => void;
  onNavigatePage: (tab: string) => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({
  initialMode = 'login',
  initialReferralCode = '',
  onSuccess,
  onNavigatePage,
}) => {
  const {
    firebaseUser,
    signInWithEmail,
    signUpWithEmail,
    sendPasswordReset,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>(() =>
    extractReferralCodeFromUrl() ? 'register' : initialMode
  );
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [referralCode, setReferralCode] = useState<string>(
    () => normalizeReferralCode(initialReferralCode) || resolveActiveReferralCode()
  );
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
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

  useEffect(() => {
    const urlCode = extractReferralCodeFromUrl();
    const resolved = urlCode || normalizeReferralCode(initialReferralCode) || resolveActiveReferralCode();
    if (resolved) {
      savePendingReferralCode(resolved);
      setReferralCode(resolved);
    }
    setMode(urlCode ? 'register' : initialMode);
    setErrorMessage(null);
    setStatusMessage(null);
  }, [initialMode, initialReferralCode]);

  useEffect(() => {
    const syncFromUrl = () => {
      const urlCode = extractReferralCodeFromUrl();
      if (urlCode) {
        savePendingReferralCode(urlCode);
        setReferralCode(urlCode);
        setMode('register');
      } else {
        const active = resolveActiveReferralCode();
        if (active) {
          setReferralCode((prev) => prev || active);
        }
      }
    };

    window.addEventListener('popstate', syncFromUrl);
    window.addEventListener('hashchange', syncFromUrl);
    return () => {
      window.removeEventListener('popstate', syncFromUrl);
      window.removeEventListener('hashchange', syncFromUrl);
    };
  }, []);

  useEffect(() => {
    if (firebaseUser) {
      onSuccess();
    }
  }, [firebaseUser, onSuccess]);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMessage(null);
    setStatusMessage(null);
    setOtpStep({ active: false, otpToken: '', maskedEmail: '', cooldown: 0 });
    setOtpCode('');
    if (nextMode === 'register') {
      const active = resolveActiveReferralCode();
      if (active) {
        setReferralCode((prev) => prev || active);
      }
    }
  };

  const handleResendSignupOtp = async () => {
    if (resendingOtp || otpStep.cooldown > 0) return;
    setErrorMessage(null);
    setStatusMessage(null);
    setResendingOtp(true);
    try {
      const res = await requestSignupEmailOtp({
        fullName: fullName.trim(),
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
        setStatusMessage(`A fresh verification code was sent to ${res.maskedEmail || email.trim()}.`);
      }
    } catch (err) {
      setErrorMessage(formatFirebaseAuthError(err));
    } finally {
      setResendingOtp(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    if (mode === 'reset') {
      if (!email.trim()) {
        setErrorMessage('Enter the email address for your account.');
        return;
      }
      setSubmitting(true);
      try {
        await sendPasswordReset(email);
        setStatusMessage(`We sent a password reset link to ${email.trim()}. Please check your email.`);
      } catch (err) {
        setErrorMessage(formatFirebaseAuthError(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'register' && !otpStep.active) {
      if (fullName.trim().length < 2) {
        setErrorMessage('Please enter your full name (at least 2 letters).');
        return;
      }
      if (password.length < 6) {
        setErrorMessage('Password must be at least 6 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMessage('Passwords do not match.');
        return;
      }
      if (!humanCheck.ready) {
        setErrorMessage('Please complete the human verification security check.');
        return;
      }
    }

    if (mode === 'register' && otpStep.active) {
      const cleanedOtp = otpCode.replace(/\D/g, '').slice(0, 6);
      if (cleanedOtp.length !== 6) {
        setErrorMessage('Please enter the 6-digit verification code from your email.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
      } else if (!otpStep.active) {
        const otpRes = await requestSignupEmailOtp({
          fullName: fullName.trim(),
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
            `We sent a 6-digit verification code to ${otpRes.maskedEmail || email.trim()}. Enter it below to finish.`
          );
          return;
        }

        await signUpWithEmail({
          fullName: fullName.trim(),
          email,
          password,
          referralCode: normalizeReferralCode(referralCode) || undefined,
          challengeToken: humanCheck.challengeToken,
          challengeAnswer: humanCheck.answer,
          honeypot: humanCheck.honeypot,
        });
      } else {
        await signUpWithEmail({
          fullName: fullName.trim(),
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
        subtitle:
          mode === 'login'
            ? 'You are signed in and ready to go.'
            : 'Welcome to Indexa Capital. Your account is ready to use.',
        intensity: mode === 'login' ? 'standard' : 'grand',
      });
      onSuccess();
    } catch (err) {
      setErrorMessage(formatFirebaseAuthError(err));
      if (mode === 'register' && !otpStep.active) {
        setChallengeRefresh((n) => n + 1);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full bg-[#000000] text-[#F4F4F5] font-sans selection:bg-white/20 selection:text-white flex flex-col pb-[env(safe-area-inset-bottom,0px)]">
      {/* Clean Three-Zone Top Bar */}
      <header className="w-full border-b border-[#1E1E22] bg-[#0A0A0B]/90 backdrop-blur-md pt-[env(safe-area-inset-top,0px)]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-6">
          <button
            type="button"
            onClick={() => onNavigatePage('landing')}
            className="flex items-center gap-2 sm:gap-3 min-w-0 cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 rounded-lg"
          >
            <img
              src="/logo.jpeg"
              alt="Indexa Capital"
              className="h-7 w-7 sm:h-8 sm:w-8 rounded-lg object-cover border border-[#2E2E34] shrink-0"
            />
            <span className="font-bold text-xs sm:text-sm tracking-tight text-white truncate">
              INDEXA CAPITAL
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-[#A1A1AA]">
            <button
              type="button"
              onClick={() => onNavigatePage('landing')}
              className="hover:text-white transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              Overview
            </button>
            <button
              type="button"
              onClick={() => onNavigatePage('roadmap')}
              className="hover:text-white transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              Execution Roadmap
            </button>
            <button
              type="button"
              onClick={() => onNavigatePage('about')}
              className="hover:text-white transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              About
            </button>
            <button
              type="button"
              onClick={() => onNavigatePage('referral-partner')}
              className="hover:text-white transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              Referral Partner
            </button>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <LanguageSwitcher variant="labeled" compactOnMobile align="right" />
            <button
              type="button"
              onClick={() => onNavigatePage('landing')}
              className="inline-flex items-center gap-1 sm:gap-1.5 text-xs font-medium text-[#D4D4D8] hover:text-white px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl border border-[#242428] hover:border-[#3A3A42] bg-[#111114] transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Back to Home</span>
              <span className="sm:hidden">Home</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left Column: Simple Overview (Desktop) */}
          <div className="hidden lg:flex lg:col-span-6 flex-col justify-between space-y-8 pr-4">
            <div className="space-y-4">
              <p className="text-xs font-medium text-[#4ADE80] tracking-wide">
                Indexa Capital Account
              </p>
              <h1 className="text-4xl font-extrabold text-white tracking-tight leading-[1.12] [text-wrap:balance]">
                Grow Your Money With Simple Daily Returns.
              </h1>
              <p className="text-sm text-[#A1A1AA] leading-relaxed max-w-md">
                Sign in to your Indexa Capital account to check your balance, track your active plans, and withdraw anytime.
              </p>
            </div>

            <div className="border-t border-[#1E1E22] divide-y divide-[#1E1E22] text-sm">
              <div className="py-4 flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-xs font-semibold text-white">01. Daily Returns</h2>
                  <p className="text-xs text-[#8E8E93] mt-1">
                    Earn 5% every day across 10, 20, 30, or 40-day plans.
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-[#4ADE80] shrink-0">
                  5% / day
                </span>
              </div>

              <div className="py-4 flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-xs font-semibold text-white">02. Easy Deposits &amp; Payouts</h2>
                  <p className="text-xs text-[#8E8E93] mt-1">
                    Add funds with crypto and withdraw with zero extra fees.
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-[#D4D4D8] shrink-0">
                  Zero fee
                </span>
              </div>

              <div className="py-4 flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-xs font-semibold text-white">03. Private &amp; Safe Account</h2>
                  <p className="text-xs text-[#8E8E93] mt-1">
                    Your balance, active plans, and earnings are kept private and belong strictly to you.
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-[#D4D4D8] shrink-0">
                  Protected
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs text-[#71717A]">
              <button
                type="button"
                onClick={() => onNavigatePage('privacy')}
                className="hover:text-[#D4D4D8] transition cursor-pointer"
              >
                Privacy Policy
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => onNavigatePage('terms')}
                className="hover:text-[#D4D4D8] transition cursor-pointer"
              >
                Terms of Service
              </button>
            </div>
          </div>

          {/* Right Column: Primary Auth Card */}
          <div className="lg:col-span-6 w-full max-w-md mx-auto">
            <div className="bg-[#0D0D10] border border-[#242428] rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5">
              {/* Header & Mode Switcher */}
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                      {mode === 'login' && 'Sign In'}
                      {mode === 'register' && 'Create Account'}
                      {mode === 'reset' && 'Reset Password'}
                    </h2>
                    <p className="text-xs text-[#8E8E93] mt-1">
                      {mode === 'login' && 'Sign in to check your balance and active plans.'}
                      {mode === 'register' && 'Create your Indexa Capital account in under a minute.'}
                      {mode === 'reset' && 'Enter your email and we will send you a reset link.'}
                    </p>
                  </div>
                  <div className="sm:hidden w-full">
                    <LanguageSwitcher variant="full" align="left" />
                  </div>
                  <LanguageSwitcher
                    variant="labeled"
                    align="right"
                    className="hidden sm:inline-block shrink-0"
                  />
                </div>

                {mode !== 'reset' && (
                  <div className="grid grid-cols-2 gap-1 p-1 bg-[#141418] border border-[#222228] rounded-xl">
                    <button
                      type="button"
                      onClick={() => switchMode('login')}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                        mode === 'login'
                          ? 'bg-[#EAEAEA] text-[#0A0A0B] shadow-sm'
                          : 'text-[#A1A1AA] hover:text-white'
                      }`}
                    >
                      Sign In
                    </button>
                    <button
                      type="button"
                      onClick={() => switchMode('register')}
                      className={`py-2 px-3 rounded-lg text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                        mode === 'register'
                          ? 'bg-[#EAEAEA] text-[#0A0A0B] shadow-sm'
                          : 'text-[#A1A1AA] hover:text-white'
                      }`}
                    >
                      Create Account
                    </button>
                  </div>
                )}
                {mode === 'register' && referralCode && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-[#18261E] border border-[#234A31] flex items-center justify-between gap-2 text-xs">
                    <span className="text-[#86EFAC] font-medium">
                      Referral code applied
                    </span>
                    <span className="font-mono font-bold text-[#4ADE80] tracking-wide">
                      {referralCode}
                    </span>
                  </div>
                )}
              </div>

              {/* Error Banner */}
              {errorMessage && (
                <div
                  role="alert"
                  className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-xs flex items-start gap-2.5 leading-relaxed"
                >
                  <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Success / Status Banner */}
              {statusMessage && (
                <div
                  role="status"
                  className="p-3.5 rounded-xl bg-[#18261E] border border-[#234A31] text-[#86EFAC] text-xs flex items-start gap-2.5 leading-relaxed"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#4ADE80] shrink-0 mt-0.5" />
                  <span>{statusMessage}</span>
                </div>
              )}

              {/* Email / Password Form */}
              <form onSubmit={handleSubmit} className="space-y-3.5">
                {mode === 'register' && otpStep.active ? (
                  <div className="space-y-4">
                    <div className="p-3.5 rounded-2xl bg-[#121216] border border-[#24242B] text-xs text-[#D4D4D8] flex items-center gap-2.5">
                      <Mail className="w-4 h-4 text-[#4ADE80] shrink-0" />
                      <span>
                        Check <strong className="text-white">{otpStep.maskedEmail}</strong> for your 6-digit verification code.
                      </span>
                    </div>

                    <div>
                      <label
                        htmlFor="auth-signup-otp"
                        className="text-xs text-[#D4D4D8] font-medium block mb-1.5"
                      >
                        Email Verification Code
                      </label>
                      <input
                        id="auth-signup-otp"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        autoFocus
                        required
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="000000"
                        className="w-full min-h-[50px] bg-[#121216] border border-[#26262C] focus:border-[#4ADE80] rounded-xl px-4 py-2.5 text-center text-2xl font-mono font-bold tracking-[0.35em] text-white placeholder-[#3F3F46] focus:outline-none transition"
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        onClick={handleResendSignupOtp}
                        disabled={resendingOtp || otpStep.cooldown > 0}
                        className="inline-flex items-center gap-1.5 text-[#D4D4D8] hover:text-white disabled:text-[#71717A] transition cursor-pointer disabled:cursor-not-allowed"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${resendingOtp ? 'animate-spin' : ''}`} />
                        <span>
                          {otpStep.cooldown > 0
                            ? `Resend in ${otpStep.cooldown}s`
                            : 'Resend Code'}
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
                        className="text-[#A1A1AA] hover:text-white transition cursor-pointer"
                      >
                        Change Email
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    {mode === 'register' && (
                      <div>
                        <label
                          htmlFor="auth-fullname"
                          className="text-xs text-[#D4D4D8] font-medium block mb-1.5"
                        >
                          Full Name
                        </label>
                        <input
                          id="auth-fullname"
                          type="text"
                          required
                          maxLength={100}
                          autoComplete="name"
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Alexander Vance"
                          className="w-full min-h-[44px] bg-[#121216] border border-[#26262C] focus:border-white rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#52525B] focus:outline-none transition"
                        />
                      </div>
                    )}

                    <div>
                      <label
                        htmlFor="auth-email"
                        className="text-xs text-[#D4D4D8] font-medium block mb-1.5"
                      >
                        Email Address
                      </label>
                      <input
                        id="auth-email"
                        type="email"
                        required
                        maxLength={150}
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@company.com"
                        className="w-full min-h-[44px] bg-[#121216] border border-[#26262C] focus:border-white rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#52525B] focus:outline-none transition"
                      />
                    </div>

                {mode !== 'reset' && !(mode === 'register' && otpStep.active) && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="auth-password"
                        className="text-xs text-[#D4D4D8] font-medium"
                      >
                        Password
                      </label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => switchMode('reset')}
                          className="text-xs text-[#A1A1AA] hover:text-white transition cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={mode === 'register' ? 'At least 6 characters' : 'Enter password'}
                        className="w-full min-h-[44px] bg-[#121216] border border-[#26262C] focus:border-white rounded-xl pl-3.5 pr-11 py-2.5 text-sm text-white placeholder-[#52525B] focus:outline-none transition"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-2 rounded-lg text-[#8E8E93] hover:text-white transition cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {mode === 'register' && !otpStep.active && (
                  <>
                    <div>
                      <label
                        htmlFor="auth-confirm-password"
                        className="text-xs text-[#D4D4D8] font-medium block mb-1.5"
                      >
                        Confirm Password
                      </label>
                      <input
                        id="auth-confirm-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Type your password again"
                        className="w-full min-h-[44px] bg-[#121216] border border-[#26262C] focus:border-white rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#52525B] focus:outline-none transition"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          htmlFor="auth-referral-code"
                          className="text-xs text-[#D4D4D8] font-medium"
                        >
                          Referral Code (Optional)
                        </label>
                        {referralCode && (
                          <span className="text-[11px] font-medium text-[#4ADE80]">
                            Code Applied
                          </span>
                        )}
                      </div>
                      <input
                        id="auth-referral-code"
                        type="text"
                        maxLength={32}
                        value={referralCode}
                        onChange={(e) => setReferralCode(normalizeReferralCode(e.target.value))}
                        placeholder="Enter a friend's code if you have one"
                        className="w-full min-h-[44px] bg-[#121216] border border-[#26262C] focus:border-white rounded-xl px-3.5 py-2.5 text-sm font-mono uppercase text-white placeholder-[#52525B] focus:outline-none transition"
                      />
                    </div>

                    <HumanCheckField
                      refreshSignal={challengeRefresh}
                      onChange={setHumanCheck}
                    />
                  </>
                )}
                  </>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[44px] mt-1 bg-[#EAEAEA] hover:bg-white disabled:opacity-60 text-[#0A0A0B] py-2.5 px-4 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-lg active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white whitespace-nowrap"
                >
                  {submitting ? (
                    <>
                      <span className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                      <span>
                        {mode === 'login' && 'Signing In...'}
                        {mode === 'register' && (otpStep.active ? 'Verifying & Creating...' : 'Sending Verification...')}
                        {mode === 'reset' && 'Sending Reset Link...'}
                      </span>
                    </>
                  ) : (
                    <>
                      {mode === 'reset' ? (
                        <Mail className="w-4 h-4" />
                      ) : (
                        <Lock className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {mode === 'login' && 'Sign In'}
                        {mode === 'register' && (otpStep.active ? 'Verify & Create Account' : 'Create Account')}
                        {mode === 'reset' && 'Send Reset Link'}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </form>

              {/* Mode Footer Links */}
              {mode === 'reset' ? (
                <div className="pt-3 border-t border-[#1F1F24] text-center">
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="text-xs text-[#D4D4D8] hover:text-white font-medium transition cursor-pointer"
                  >
                    Back to Sign In
                  </button>
                </div>
              ) : (
                <div className="pt-3 border-t border-[#1F1F24] flex flex-col items-center gap-2.5 text-xs text-[#71717A]">
                  <div className="flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#4ADE80]" />
                    <span>Private &amp; Safe Sign In</span>
                  </div>
                  <div className="flex items-center gap-2 lg:hidden">
                    <button
                      type="button"
                      onClick={() => onNavigatePage('privacy')}
                      className="hover:text-white transition cursor-pointer"
                    >
                      Privacy Policy
                    </button>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => onNavigatePage('terms')}
                      className="hover:text-white transition cursor-pointer"
                    >
                      Terms of Service
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
