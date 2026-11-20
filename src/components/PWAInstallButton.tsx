import React, { useState } from 'react';
import { Download, Smartphone, CheckCircle2 } from 'lucide-react';
import { usePWAInstall, useOnlineStatus } from '../hooks/usePWAInstall.ts';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'full';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'compact' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'full') {
      return (
        <div className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#4ADE80] bg-[#18261E] border border-[#234A31] px-3 py-1.5 rounded-xl">
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>Saved on This Device (Always Signed In)</span>
        </div>
      );
    }
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-1.5 rounded-xl bg-[#EAEAEA] hover:bg-white text-[#111113] px-3 py-1.5 text-xs font-semibold shadow-sm transition cursor-pointer active:scale-95"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Install App</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[#2E2E34] bg-[#18181C] hover:bg-[#222228] px-3 py-1.5 text-xs font-medium text-[#EAEAEA] transition cursor-pointer"
        >
          <Smartphone className="w-3.5 h-3.5 text-[#4ADE80]" />
          <span>Install App</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/75 backdrop-blur-sm px-4 pt-[calc(1rem+env(safe-area-inset-top,0px))] pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
            <div className="w-full max-w-sm rounded-2xl bg-[#141416] border border-[#242428] p-5 shadow-2xl space-y-3">
              <h3 className="text-base font-bold text-white">Install Indexa Capital</h3>
              <p className="text-xs text-[#A1A1AA] leading-relaxed">
                Save the app on your home screen so you stay signed in anytime:
                <br />
                <br />
                1. Tap the <strong>Share</strong> button in your browser.
                <br />
                2. Tap <strong>Add to Home Screen</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-xl bg-[#EAEAEA] hover:bg-white py-2.5 text-xs font-bold text-[#111113] transition cursor-pointer"
              >
                Got It
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] sm:bottom-6 left-1/2 -translate-x-1/2 z-[100] flex items-center gap-2 rounded-xl bg-amber-500/95 px-3 py-1.5 text-[11px] font-semibold text-[#0A0A0B] shadow-lg whitespace-nowrap">
      <span className="h-2 w-2 rounded-full bg-[#0A0A0B] animate-pulse" />
      <span>No Internet — Showing Saved Info</span>
    </div>
  );
};
