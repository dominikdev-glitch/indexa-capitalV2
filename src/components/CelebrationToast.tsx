import React, { useEffect, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { CelebrationPayload, subscribeCelebrations } from '../utils/celebration.ts';

export const CelebrationToast: React.FC = () => {
  const [active, setActive] = useState<(CelebrationPayload & { id: number }) | null>(null);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsub = subscribeCelebrations((payload) => {
      const next = { ...payload, id: Date.now() };
      setActive(next);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        setActive((prev) => (prev?.id === next.id ? null : prev));
      }, 4200);
    });
    return () => {
      unsub();
      if (timer) clearTimeout(timer);
    };
  }, []);

  if (!active) return null;

  return (
    <div className="fixed top-[calc(0.75rem+env(safe-area-inset-top,0px))] left-1/2 -translate-x-1/2 z-[120] w-[calc(100%-2rem)] max-w-md pointer-events-none">
      <div className="pointer-events-auto bg-[#121614]/95 backdrop-blur-xl border border-[#2C5B3C] rounded-2xl p-3.5 shadow-2xl shadow-emerald-950/50 flex items-start gap-3 animate-in fade-in slide-in-from-top-4 duration-300">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#4ADE80]/25 to-amber-400/20 border border-[#4ADE80]/40 flex items-center justify-center shrink-0">
          <Sparkles className="w-4.5 h-4.5 text-[#4ADE80]" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#4ADE80]">
              {active.badge || 'Hurray!'}
            </span>
          </div>
          <h4 className="text-xs sm:text-sm font-bold text-white leading-snug mt-0.5">
            {active.title}
          </h4>
          {active.subtitle && (
            <p className="text-[11px] text-[#A1A1AA] mt-0.5 leading-relaxed">
              {active.subtitle}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setActive(null)}
          className="text-[#71717A] hover:text-white p-1 transition cursor-pointer shrink-0"
          aria-label="Close celebration notice"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
