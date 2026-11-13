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
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { useAuth, formatFirebaseAuthError } from '../context/AuthContext.tsx';
import {
  extractReferralCodeFromUrl,
  getPendingReferralCode,
  normalizeReferralCode,
} from '../utils/referral.ts';

export type AuthMode = 'login' | 'register' | 'reset';

interface AuthPageProps {
  initialMode?: AuthMode;
  onSuccess: () => void;
  onNavigatePage: (tab: string) => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({
  initialMode = 'login',
  onSuccess,
  onNavigatePage,
}) => {
  const {
    firebaseUser,
    signInWithEmail,
    signUpWithEmail,
    sendPasswordReset,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [referralCode, setReferralCode] = useState<string>(
    () => getPendingReferralCode() || extractReferralCodeFromUrl()
  );
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    setMode(initialMode);
    setErrorMessage(null);
    setStatusMessage(null);
  }, [initialMode]);

  useEffect(() => {
    if (firebaseUser) {
      onSuccess();
    }
  }, [firebaseUser, onSuccess]);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMessage(null);
    setStatusMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    if (mode === 'reset') {
      if (!email.trim()) {
        setErrorMessage('Enter the email address associated with your account.');
        return;
      }
      setSubmitting(true);
      try {
        await sendPasswordReset(email);
        setStatusMessage(`Password reset instructions sent to ${email.trim()}. Check your inbox.`);
      } catch (err) {
        setErrorMessage(formatFirebaseAuthError(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (mode === 'register') {
      if (fullName.trim().length < 2) {
        setErrorMessage('Please enter your full legal name (at least 2 characters).');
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
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
      } else {
        await signUpWithEmail({
          fullName: fullName.trim(),
          email,
          password,
          referralCode: normalizeReferralCode(referralCode) || undefined,
        });
      }
      confetti({ particleCount: 45, spread: 55, origin: { y: 0.6 } });
      onSuccess();
    } catch (err) {
      setErrorMessage(formatFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#000000] text-[#F4F4F5] font-sans selection:bg-white/20 selection:text-white flex flex-col">
      {/* Clean Three-Zone Top Bar */}
      <header className="w-full border-b border-[#1E1E22] bg-[#0A0A0B]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          <button
            type="button"
            onClick={() => onNavigatePage('landing')}
            className="flex items-center gap-3 cursor-pointer text-left shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40 rounded-lg"
          >
            <img
              src="/logo.jpeg"
              alt="Indexa Capital"
              className="h-8 w-8 rounded-lg object-cover border border-[#2E2E34]"
            />
            <span className="font-bold text-sm tracking-tight text-white whitespace-nowrap">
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

          <button
            type="button"
            onClick={() => onNavigatePage('landing')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D4D4D8] hover:text-white px-3 py-2 rounded-xl border border-[#242428] hover:border-[#3A3A42] bg-[#111114] transition whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left Column: Institutional Custody Context (Desktop) */}
          <div className="hidden lg:flex lg:col-span-6 flex-col justify-between space-y-8 pr-4">
            <div className="space-y-4">
              <p className="text-xs font-medium text-[#4ADE80] tracking-wide">
                Indexa Capital Client Portal
              </p>
              <h1 className="text-4xl font-extrabold text-white tracking-tight leading-[1.12] [text-wrap:balance]">
                Institutional Digital Custody &amp; Term Yield Access.
              </h1>
              <p className="text-sm text-[#A1A1AA] leading-relaxed max-w-md">
                Sign in to your Indexa Capital account to view real-time wallet balances, monitor active daily cycles, and authorize USDT TRC20 or Base USDC settlements.
              </p>
            </div>

            <div className="border-t border-[#1E1E22] divide-y divide-[#1E1E22] text-sm">
              <div className="py-4 flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-xs font-semibold text-white">01. Daily Fixed-Term Execution</h2>
                  <p className="text-xs text-[#8E8E93] mt-1">
                    5% daily yield distributions across 10, 20, 30, and 40-day allocation contracts.
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-[#4ADE80] shrink-0">
                  5.00% / day
                </span>
              </div>

              <div className="py-4 flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-xs font-semibold text-white">02. Multi-Chain Settlement</h2>
                  <p className="text-xs text-[#8E8E93] mt-1">
                    Instant deposits across 7 networks with zero-surcharge USDT TRC20 &amp; Base USDC payouts.
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-[#D4D4D8] shrink-0">
                  0.00% fee
                </span>
              </div>

              <div className="py-4 flex items-start justify-between gap-4">
                <div>
                  <h2 className="text-xs font-semibold text-white">03. Isolated Investor Ledger</h2>
                  <p className="text-xs text-[#8E8E93] mt-1">
                    Every wallet, contract, and payout is cryptographically scoped to your verified investor account.
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums text-[#D4D4D8] shrink-0">
                  Private Vault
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

          {/* Right Column: Primary White-Label Auth Card */}
          <div className="lg:col-span-6 w-full max-w-md mx-auto">
            <div className="bg-[#0D0D10] border border-[#242428] rounded-3xl p-6 sm:p-8 shadow-2xl space-y-5">
              {/* Header & Mode Switcher */}
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                      {mode === 'login' && 'Sign In'}
                      {mode === 'register' && 'Create Account'}
                      {mode === 'reset' && 'Reset Password'}
                    </h2>
                    <p className="text-xs text-[#8E8E93] mt-1">
                      {mode === 'login' && 'Access your Indexa Capital portfolio and settlement vault.'}
                      {mode === 'register' && 'Open an Indexa Capital investor account.'}
                      {mode === 'reset' && 'Receive a password reset link via email.'}
                    </p>
                  </div>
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

                {mode !== 'reset' && (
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
                        placeholder={mode === 'register' ? 'Minimum 6 characters' : 'Enter password'}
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

                {mode === 'register' && (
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
                        placeholder="Re-enter password"
                        className="w-full min-h-[44px] bg-[#121216] border border-[#26262C] focus:border-white rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-[#52525B] focus:outline-none transition"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          htmlFor="auth-referral-code"
                          className="text-xs text-[#D4D4D8] font-medium"
                        >
                          Partner Code (Optional)
                        </label>
                        {referralCode && (
                          <span className="text-[11px] font-medium text-[#4ADE80]">
                            Invitation Applied
                          </span>
                        )}
                      </div>
                      <input
                        id="auth-referral-code"
                        type="text"
                        maxLength={32}
                        value={referralCode}
                        onChange={(e) => setReferralCode(normalizeReferralCode(e.target.value))}
                        placeholder="Enter partner code if invited"
                        className="w-full min-h-[44px] bg-[#121216] border border-[#26262C] focus:border-white rounded-xl px-3.5 py-2.5 text-sm font-mono uppercase text-white placeholder-[#52525B] focus:outline-none transition"
                      />
                    </div>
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
                        {mode === 'register' && 'Creating Account...'}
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
                        {mode === 'register' && 'Create Investor Account'}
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
                    <span>256-Bit Encrypted Investor Access</span>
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
