import React, { useState } from 'react';
import {
  X,
  Lock,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  User,
  Shield,
  Layers,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import confetti from 'canvas-confetti';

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
  const { signInWithGoogle, signInWithDemoUser } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      await signInWithGoogle();
      confetti({ particleCount: 40, spread: 50, origin: { y: 0.6 } });
      onSuccess();
      onClose();
    } catch (err: any) {
      console.warn('Google sign-in error:', err);
      setErrorMessage(err.message || 'Google sign-in was canceled or restricted in this environment.');
    } finally {
      setLoading(false);
    }
  };

  const handleDemoSignIn = async (role: 'investor' | 'admin') => {
    setLoading(true);
    setErrorMessage(null);
    try {
      await signInWithDemoUser(role);
      confetti({ particleCount: 50, spread: 60, origin: { y: 0.6 } });
      onSuccess();
      onClose();
    } catch (err: any) {
      console.warn('Demo sign-in error:', err);
      setErrorMessage(err.message || 'Failed to authenticate session.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMessage(null);
    try {
      // In this client sandbox, instant sign-in activates the user profile session
      await signInWithDemoUser('investor');
      if (fullName) {
        localStorage.setItem('user_display_name', fullName);
      }
      confetti({ particleCount: 50, spread: 60, origin: { y: 0.6 } });
      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMessage(err.message || 'Authentication failed. Please try again.');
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
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="absolute top-5 right-5 p-2 rounded-xl bg-[#17171A] hover:bg-[#222226] text-[#A1A1AA] hover:text-white transition cursor-pointer"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Modal Header */}
        <div className="flex items-center gap-2.5 mb-1">
          <img
            src="/logo.jpeg"
            alt="Indexa Capital"
            className="w-7 h-7 rounded-lg object-cover border border-[#2E2E34]"
          />
          <span className="text-xs uppercase tracking-wider text-[#A1A1AA] font-semibold">
            Indexa Capital Trades
          </span>
        </div>

        <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight mt-1">
          {mode === 'login' ? 'Institutional Access' : 'Create Investment Account'}
        </h2>
        <p className="text-xs text-[#8E8E93] mt-1">
          {mode === 'login'
            ? 'Sign in to monitor account balances, manage term plans, and execute settlements.'
            : 'Join Indexa Capital for automated 5% daily yields and multi-chain digital custody.'}
        </p>

        {/* Error notification */}
        {errorMessage && (
          <div className="mt-3.5 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Quick Auth Actions */}
        <div className="mt-5 space-y-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={handleGoogleSignIn}
            className="w-full bg-[#17171A] hover:bg-[#222226] border border-[#2E2E34] text-white py-2.5 px-4 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99]"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24">
              <path
                fill="#EA4335"
                d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.5 1 3.7 3.6 1.9 7.3l3.7 2.9C6.5 7.4 9 5 12 5z"
              />
              <path
                fill="#4285F4"
                d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.7l3.7 2.9c2.2-2 3.7-5 3.7-8.8z"
              />
              <path
                fill="#FBBC05"
                d="M5.6 14.8c-.2-.7-.4-1.5-.4-2.8s.2-2.1.4-2.8L1.9 6.3C.7 8.7 0 10.3 0 12s.7 3.3 1.9 5.7l3.7-2.9z"
              />
              <path
                fill="#34A853"
                d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3 0-5.5-2.4-6.4-5.2L1.9 16C3.7 19.7 7.5 23 12 23z"
              />
            </svg>
            <span>Continue with Google</span>
          </button>

          {/* Instant 1-Click Sandbox Portals */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => handleDemoSignIn('investor')}
              className="bg-[#EAEAEA] hover:bg-white text-[#111113] py-2.5 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer shadow-md active:scale-95"
            >
              <User className="w-3.5 h-3.5" />
              <span>Launch Dashboard</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => handleDemoSignIn('admin')}
              className="bg-[#1C1C1F] hover:bg-[#27272B] text-white border border-[#2E2E34] py-2.5 px-3 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
            >
              <Shield className="w-3.5 h-3.5 text-amber-400" />
              <span>Admin Portal</span>
            </button>
          </div>
        </div>

        {/* Divider */}
        <div className="relative my-4 flex items-center">
          <div className="flex-grow border-t border-[#1F1F24]" />
          <span className="flex-shrink mx-3 text-[10px] text-[#71717A] uppercase tracking-wider">
            Or sign in with email
          </span>
          <div className="flex-grow border-t border-[#1F1F24]" />
        </div>

        {/* Traditional Email Form */}
        <form onSubmit={handleSubmitEmail} className="space-y-3">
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
              Work / Investor Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="investor@indexacapitaltrades.com"
              className="w-full bg-[#121215] border border-[#242428] focus:border-white rounded-xl px-3.5 py-2 text-xs text-white placeholder-[#52525B] focus:outline-none transition"
            />
          </div>

          <div>
            <label className="text-[11px] text-[#A1A1AA] font-medium block mb-1">
              Account Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full bg-[#121215] border border-[#242428] focus:border-white rounded-xl px-3.5 py-2 text-xs text-white placeholder-[#52525B] focus:outline-none transition"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full mt-2 bg-[#EAEAEA] hover:bg-white text-[#111113] py-2.5 px-4 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer shadow-lg active:scale-[0.99]"
          >
            {loading ? (
              <span className="flex items-center gap-2">
                <span className="w-3.5 h-3.5 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                Connecting Secure Gateway...
              </span>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" />
                <span>{mode === 'login' ? 'Sign In to Dashboard' : 'Open Qualified Account'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </form>

        {/* Switch mode */}
        <div className="mt-4 pt-3 border-t border-[#1F1F24] text-center text-xs text-[#8E8E93]">
          {mode === 'login' ? (
            <span>
              New to Indexa Capital?{' '}
              <button
                type="button"
                onClick={() => setMode('register')}
                className="text-white hover:underline font-semibold cursor-pointer"
              >
                Create Account
              </button>
            </span>
          ) : (
            <span>
              Already hold an account?{' '}
              <button
                type="button"
                onClick={() => setMode('login')}
                className="text-white hover:underline font-semibold cursor-pointer"
              >
                Sign In
              </button>
            </span>
          )}
        </div>

        {/* Security watermark */}
        <div className="mt-4 flex items-center justify-center gap-1.5 text-[10px] text-[#71717A]">
          <ShieldCheck className="w-3.5 h-3.5 text-[#4ADE80]" />
          <span>256-Bit SSL Encryption • Multi-Chain Cold Custody</span>
        </div>
      </div>
    </div>
  );
};
