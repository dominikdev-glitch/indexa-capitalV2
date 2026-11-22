import React, { useState } from 'react';
import {
  X,
  Lock,
  ArrowRight,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { useAuth, formatFirebaseAuthError } from '../context/AuthContext.tsx';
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

  if (!isOpen) return null;

  const handleSubmitEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (mode === 'register' && !humanCheck.ready) {
      setErrorMessage('Please complete the human verification security check.');
      return;
    }
    setLoading(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
      } else {
        await signUpWithEmail({
          fullName: fullName.trim() || email.split('@')[0],
          email,
          password,
          referralCode: normalizeReferralCode(referralCode) || undefined,
          challengeToken: humanCheck.challengeToken,
          challengeAnswer: humanCheck.answer,
          honeypot: humanCheck.honeypot,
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
      if (mode === 'register') {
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

        <form onSubmit={handleSubmitEmail} className="mt-5 space-y-3">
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

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-2 bg-[#EAEAEA] hover:bg-white text-[#111113] py-2.5 px-4 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-lg active:scale-[0.99]"
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                {mode === 'login' ? 'Signing In...' : 'Creating Account...'}
              </span>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" />
                <span>{mode === 'login' ? 'Sign In' : 'Create Account'}</span>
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
                  setErrorMessage(null);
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
                  setErrorMessage(null);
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
