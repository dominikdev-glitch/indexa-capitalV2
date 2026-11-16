import React, { useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { CelebrationPayload, subscribeCelebrations } from '../utils/celebration.ts';
import { Hurray3DCanvas, CelebrationIntensity } from './Hurray3DCanvas.tsx';

export const CelebrationToast: React.FC = () => {
  const [activeToast, setActiveToast] = useState<(CelebrationPayload & { id: number }) | null>(null);
  const [activeBurst, setActiveBurst] = useState<{
    id: number;
    intensity: CelebrationIntensity;
  } | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsub = subscribeCelebrations((payload) => {
      const nextId = Date.now() + Math.floor(Math.random() * 1000);
      const intensity: CelebrationIntensity = payload.intensity || 'grand';

      setActiveBurst({ id: nextId, intensity });

      if (payload.title) {
        const nextToast = { ...payload, id: nextId };
        setActiveToast(nextToast);
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          setActiveToast((prev) => (prev?.id === nextId ? null : prev));
        }, 4400);
      }
    });
    return () => {
      unsub();
      if (timer) clearTimeout(timer);
    };
  }, []);

  return (
    <>
      {activeBurst && (
        <Hurray3DCanvas
          key={activeBurst.id}
          burstId={activeBurst.id}
          intensity={activeBurst.intensity}
          onComplete={(completedId) => {
            setActiveBurst((prev) => (prev?.id === completedId ? null : prev));
          }}
        />
      )}

      {activeToast && (
        <div className="fixed top-[calc(0.75rem+env(safe-area-inset-top,0px))] left-1/2 -translate-x-1/2 z-[120] w-[calc(100%-2rem)] max-w-md pointer-events-none">
          <div className="pointer-events-auto bg-[#0D120F]/95 border border-[#2C5B3C] rounded-2xl p-3.5 shadow-2xl shadow-black/70 flex items-start gap-3 animate-in fade-in slide-in-from-top-4 duration-300">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#4ADE80]/25 to-amber-400/20 border border-[#4ADE80]/40 flex items-center justify-center shrink-0">
              <Sparkles className="w-4.5 h-4.5 text-[#4ADE80]" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#4ADE80]">
                  {activeToast.badge || 'Hurray!'}
                </span>
              </div>
              <h4 className="text-xs sm:text-sm font-bold text-white leading-snug mt-0.5">
                {activeToast.title}
              </h4>
              {activeToast.subtitle && (
                <p className="text-[11px] text-[#A1A1AA] mt-0.5 leading-relaxed">
                  {activeToast.subtitle}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => setActiveToast(null)}
              className="text-[#71717A] hover:text-white p-1 transition cursor-pointer shrink-0"
              aria-label="Close celebration notice"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </>
  );
};
