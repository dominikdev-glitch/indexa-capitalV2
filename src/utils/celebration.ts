import { CelebrationIntensity } from '../components/Hurray3DCanvas.tsx';

export interface CelebrationPayload {
  title: string;
  subtitle?: string;
  badge?: string;
  intensity?: CelebrationIntensity;
}

const CELEBRATION_EVENT = 'indexa:hurray-celebration';

function playHurrayChime(intensity: CelebrationIntensity) {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = intensity === 'grand' ? [523.25, 659.25, 783.99, 1046.5] : [587.33, 783.99, 987.77];
    const now = ctx.currentTime;

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.065);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.065);
      gain.gain.exponentialRampToValueAtTime(0.055, now + idx * 0.065 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.065 + 0.34);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.065);
      osc.stop(now + idx * 0.065 + 0.36);
    });

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Ignore audio context restrictions
  }
}

export function triggerHurrayEffect(payload?: CelebrationPayload): void {
  const intensity: CelebrationIntensity = payload?.intensity || 'grand';

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(intensity === 'grand' ? [35, 30, 65, 30, 90] : [25, 25, 45]);
    }
  } catch {
    // Ignore vibration errors
  }

  playHurrayChime(intensity);

  if (typeof window !== 'undefined') {
    const detail: CelebrationPayload = payload || {
      title: '',
      intensity,
    };
    window.dispatchEvent(new CustomEvent<CelebrationPayload>(CELEBRATION_EVENT, { detail }));
  }
}

export function subscribeCelebrations(handler: (payload: CelebrationPayload) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (e: Event) => {
    const custom = e as CustomEvent<CelebrationPayload>;
    if (custom.detail) {
      handler(custom.detail);
    }
  };
  window.addEventListener(CELEBRATION_EVENT, listener);
  return () => window.removeEventListener(CELEBRATION_EVENT, listener);
}
