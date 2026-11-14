import confetti from 'canvas-confetti';

export interface CelebrationPayload {
  title: string;
  subtitle?: string;
  badge?: string;
  intensity?: 'subtle' | 'standard' | 'grand';
}

const CELEBRATION_EVENT = 'indexa:hurray-celebration';

function playHurrayChime(intensity: 'subtle' | 'standard' | 'grand') {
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
  const intensity = payload?.intensity || 'grand';
  const palette = ['#4ADE80', '#22C55E', '#FFFFFF', '#FACC15', '#38BDF8', '#EAEAEA'];

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(intensity === 'grand' ? [35, 30, 65, 30, 90] : [25, 25, 45]);
    }
  } catch {
    // Ignore vibration errors
  }

  playHurrayChime(intensity);

  try {
    if (intensity === 'subtle') {
      confetti({
        particleCount: 45,
        spread: 60,
        startVelocity: 32,
        origin: { y: 0.68 },
        colors: palette,
        disableForReducedMotion: true,
      });
    } else if (intensity === 'standard') {
      confetti({
        particleCount: 75,
        spread: 75,
        startVelocity: 40,
        origin: { y: 0.62 },
        colors: palette,
        disableForReducedMotion: true,
      });
    } else {
      // Grand multi-cannon Hurray burst
      confetti({
        particleCount: 70,
        angle: 60,
        spread: 62,
        startVelocity: 48,
        origin: { x: 0.06, y: 0.68 },
        colors: palette,
        disableForReducedMotion: true,
      });
      confetti({
        particleCount: 70,
        angle: 120,
        spread: 62,
        startVelocity: 48,
        origin: { x: 0.94, y: 0.68 },
        colors: palette,
        disableForReducedMotion: true,
      });
      confetti({
        particleCount: 90,
        spread: 95,
        startVelocity: 42,
        scalar: 1.08,
        origin: { x: 0.5, y: 0.55 },
        colors: palette,
        disableForReducedMotion: true,
      });
      setTimeout(() => {
        confetti({
          particleCount: 55,
          spread: 110,
          startVelocity: 34,
          gravity: 0.85,
          origin: { x: 0.5, y: 0.45 },
          colors: palette,
          disableForReducedMotion: true,
        });
      }, 240);
    }
  } catch {
    // Ignore canvas confetti errors in headless contexts
  }

  if (payload && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<CelebrationPayload>(CELEBRATION_EVENT, { detail: payload }));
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
