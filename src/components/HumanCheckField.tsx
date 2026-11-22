import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw, ShieldCheck } from 'lucide-react';

export interface HumanCheckValue {
  challengeToken: string;
  answer: string;
  honeypot: string;
  ready: boolean;
}

interface HumanCheckFieldProps {
  refreshSignal?: number;
  compact?: boolean;
  onChange: (value: HumanCheckValue) => void;
}

export const HumanCheckField: React.FC<HumanCheckFieldProps> = ({
  refreshSignal = 0,
  compact = false,
  onChange,
}) => {
  const [prompt, setPrompt] = useState<string>('');
  const [challengeToken, setChallengeToken] = useState<string>('');
  const [answer, setAnswer] = useState<string>('');
  const [honeypot, setHoneypot] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [loadFailed, setLoadFailed] = useState<boolean>(false);

  const loadChallenge = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    setAnswer('');
    try {
      const res = await fetch('/api/auth/challenge', { cache: 'no-store' });
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok || contentType.includes('text/html')) {
        if (contentType.includes('text/html')) {
          console.error(
            'Security check failed: /api/auth/challenge returned HTML instead of JSON. Ensure the domain routes to the Node Web Service running server.ts rather than a Static Site.'
          );
        }
        throw new Error('Could not load security check');
      }
      const data = (await res.json()) as { prompt?: string; token?: string };
      if (!data.prompt || !data.token) throw new Error('Invalid security check');
      setPrompt(data.prompt);
      setChallengeToken(data.token);
    } catch {
      setLoadFailed(true);
      setPrompt('');
      setChallengeToken('');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadChallenge();
  }, [loadChallenge, refreshSignal]);

  useEffect(() => {
    onChange({
      challengeToken,
      answer,
      honeypot,
      ready: Boolean(challengeToken && answer.trim().length > 0),
    });
  }, [challengeToken, answer, honeypot, onChange]);

  return (
    <div className="space-y-1.5">
      {/* Offscreen honeypot trap ignored by real users */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          left: '-9999px',
          width: '1px',
          height: '1px',
          overflow: 'hidden',
          opacity: 0,
          pointerEvents: 'none',
        }}
      >
        <label htmlFor="auth-company-website">Company Website</label>
        <input
          id="auth-company-website"
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={honeypot}
          onChange={(e) => setHoneypot(e.target.value)}
        />
      </div>

      <div className="flex items-center justify-between">
        <span
          className={`${compact ? 'text-[11px]' : 'text-xs'} text-[#D4D4D8] font-medium inline-flex items-center gap-1.5`}
        >
          <ShieldCheck className="w-3.5 h-3.5 text-[#4ADE80]" />
          <span>Human Verification</span>
        </span>
        <button
          type="button"
          onClick={loadChallenge}
          disabled={loading}
          className="text-[11px] text-[#A1A1AA] hover:text-white inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
          title="Get a new question"
        >
          <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          <span>New check</span>
        </button>
      </div>

      <div
        className={`flex items-center gap-2.5 bg-[#121216] border border-[#26262C] rounded-xl ${
          compact ? 'px-3 py-2' : 'px-3.5 py-2.5'
        }`}
      >
        <div className="flex-1 min-w-0">
          {loading ? (
            <span className="text-xs text-[#71717A]">Loading security check...</span>
          ) : loadFailed ? (
            <span className="text-xs text-rose-400">
              Could not load check. Tap New check.
            </span>
          ) : (
            <span className="text-xs sm:text-sm font-mono font-bold text-white">
              What is {prompt} = ?
            </span>
          )}
        </div>
        <input
          type="text"
          inputMode="numeric"
          required
          maxLength={6}
          autoComplete="off"
          value={answer}
          onChange={(e) => setAnswer(e.target.value.replace(/[^0-9-]/g, ''))}
          placeholder="Answer"
          aria-label="Security verification answer"
          className={`w-24 bg-[#09090B] border border-[#2E2E36] focus:border-white rounded-lg px-2.5 text-center font-mono font-bold text-white placeholder-[#52525B] focus:outline-none transition ${
            compact ? 'py-1.5 text-xs' : 'py-2 text-sm'
          }`}
        />
      </div>
    </div>
  );
};
