import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ArrowRight,
  TrendingUp,
  ShieldCheck,
  CheckCircle2,
  Lock,
  ChevronDown,
  Layers,
  ArrowUpRight,
  Clock,
  Sparkles,
  Zap,
  Globe,
  Wallet,
  Coins,
  Check,
  Calculator,
  ExternalLink,
} from 'lucide-react';
import {
  ALL_INVESTMENT_PLANS,
  calculateInvestmentReturn,
  QUANTUM_FAQS,
} from '../services/financialEngine.ts';
import { InvestmentPlan } from '../types/index.ts';
import { AuthModal } from './AuthModal.tsx';
import { useAuth } from '../context/AuthContext.tsx';
import confetti from 'canvas-confetti';

interface LandingViewProps {
  onEnterApp: () => void;
  onOpenPlans: (planId?: string) => void;
  onOpenDeposit: () => void;
  onOpenWithdraw: () => void;
}

export const LandingView: React.FC<LandingViewProps> = ({
  onEnterApp,
  onOpenPlans,
  onOpenDeposit,
  onOpenWithdraw,
}) => {
  const { userProfile, wallet } = useAuth();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');

  // Video State & Scrubbing
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoLoaded, setVideoLoaded] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [navScrolled, setNavScrolled] = useState(false);

  // RAF Interpolation & Video Scrubbing Refs
  const targetTimeRef = useRef(0);
  const currentVideoTimeRef = useRef(0);
  const rafIdRef = useRef<number | null>(null);
  const isSeekingRef = useRef(false);
  const pendingSeekTimeRef = useRef<number | null>(null);

  // Interactive Calculator State
  const [calcAmount, setCalcAmount] = useState<number>(1000);
  const [selectedPlanForCalc, setSelectedPlanForCalc] = useState<InvestmentPlan>(ALL_INVESTMENT_PLANS[0]);
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);
  const [customVideoUrl, setCustomVideoUrl] = useState<string | null>(null);

  // Detect mobile viewport on mount and resize
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };
    checkMobile();
    window.addEventListener('resize', checkMobile, { passive: true });
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  // Video Source paths matching user requirement:
  // "in videos folder use indexa-mobile for mobile view and indexa-hero for desktop view"
  const desktopVideoSrc = '/videos/indexa-hero.mp4?v=all-iframe-2';
  const mobileVideoSrc = '/videos/indexa-mobile.mp4?v=all-iframe-2';
  const activeVideoSrc = customVideoUrl || (isMobile ? mobileVideoSrc : desktopVideoSrc);

  // Proactively check if the server returns an actual video rather than Vite's SPA fallback HTML
  useEffect(() => {
    let isMounted = true;
    if (customVideoUrl) {
      setVideoLoaded(true);
      setVideoError(false);
      return;
    }

    const checkUrl = isMobile ? '/videos/indexa-mobile.mp4' : '/videos/indexa-hero.mp4';
    fetch(checkUrl, { method: 'HEAD' })
      .then((res) => {
        if (!isMounted) return;
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('text/html') || res.status === 404) {
          setVideoError(true);
          setVideoLoaded(true);
        } else if (contentType.includes('video')) {
          setVideoError(false);
        }
      })
      .catch(() => {
        // Let video tag handle network natively
      });

    return () => {
      isMounted = false;
    };
  }, [isMobile, customVideoUrl]);

  // Handle local video file upload / drag-and-drop
  const handleVideoFileSelected = (file: File) => {
    if (file && file.type.includes('video')) {
      const url = URL.createObjectURL(file);
      setCustomVideoUrl(url);
      setVideoError(false);
      setVideoLoaded(false);
      confetti({ particleCount: 30, spread: 50, origin: { y: 0.6 } });
    }
  };

  // Safe seek with frame accuracy on all-I-frame stream
  const safeSeek = useCallback((time: number) => {
    const video = videoRef.current;
    if (!video || video.readyState < 1) return;
    const duration = video.duration || 10;
    const clamped = Math.max(0.001, Math.min(time, duration - 0.03));

    // If browser is actively decoding a previous seek, queue this timestamp
    if (video.seeking) {
      pendingSeekTimeRef.current = clamped;
      return;
    }

    try {
      video.currentTime = clamped;
    } catch {
      // Ignore transient seek errors
    }
  }, []);

  // Called when video completes a seek step
  const handleSeeked = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;

    if (pendingSeekTimeRef.current !== null) {
      const nextTime = pendingSeekTimeRef.current;
      pendingSeekTimeRef.current = null;
      if (Math.abs(nextTime - video.currentTime) > 0.015) {
        try {
          video.currentTime = nextTime;
        } catch {
          // Ignore
        }
      }
    }
  }, []);

  // Video Scrubbing RAF Loop with adaptive step smoothing
  const updateVideoScrub = useCallback(() => {
    const video = videoRef.current;
    if (video && video.readyState >= 1) {
      const targetTime = targetTimeRef.current;
      const diff = targetTime - currentVideoTimeRef.current;
      const distance = Math.abs(diff);

      // Smooth adaptive interpolation:
      // Prevents jumping large frame chunks on fast wheel/touch scroll
      // while preserving 1:1 tactile responsiveness on slow scrolls
      if (distance > 0.005) {
        const dynamicMaxStep = distance > 1.5 ? 0.075 : distance > 0.5 ? 0.045 : 0.028;
        const lerpRate = distance > 2 ? 0.16 : 0.11;

        let step = diff * lerpRate;
        if (Math.abs(step) > dynamicMaxStep) {
          step = Math.sign(step) * dynamicMaxStep;
        }
        currentVideoTimeRef.current += step;
        safeSeek(currentVideoTimeRef.current);
      } else if (Math.abs(targetTime - video.currentTime) > 0.02 && !video.seeking) {
        currentVideoTimeRef.current = targetTime;
        safeSeek(targetTime);
      }
    }
    rafIdRef.current = requestAnimationFrame(updateVideoScrub);
  }, [safeSeek]);

  useEffect(() => {
    rafIdRef.current = requestAnimationFrame(updateVideoScrub);
    return () => {
      if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
    };
  }, [updateVideoScrub]);

  // Handle Scroll Progress across sticky 480vh section
  useEffect(() => {
    const handleScroll = () => {
      const scrollY = window.scrollY;
      setNavScrolled(scrollY > 40);

      const container = scrollContainerRef.current;
      if (!container) return;

      const rect = container.getBoundingClientRect();
      const maxScroll = container.offsetHeight - window.innerHeight;
      if (maxScroll <= 0) return;

      // rect.top is 0 when sticky starts, -maxScroll when finished
      const progress = Math.min(1, Math.max(0, -rect.top / maxScroll));
      setScrollProgress(progress);

      const video = videoRef.current;
      const duration = video?.duration || 10;
      targetTimeRef.current = progress * duration;
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleScroll, { passive: true });
    handleScroll();
    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
    };
  }, []);

  // Video Event Handlers
  const handleLoadedMetadata = () => {
    const video = videoRef.current;
    if (video) {
      video.muted = true;
      video.defaultMuted = true;
      video.playsInline = true;
      const initialTime = Math.max(0.001, targetTimeRef.current || 0.001);
      const playPromise = video.play();
      if (playPromise !== undefined) {
        playPromise
          .then(() => {
            video.pause();
            video.currentTime = initialTime;
          })
          .catch(() => {
            video.currentTime = initialTime;
          });
      } else {
        video.currentTime = initialTime;
      }
    }
    setVideoLoaded(true);
    setVideoError(false);
  };

  const handleVideoError = () => {
    // Graceful fallback if video fails to decode
    setVideoError(true);
    setVideoLoaded(true);
  };

  // Scroll to section helper
  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // Calculator outputs
  const calcOutput = calculateInvestmentReturn(calcAmount, selectedPlanForCalc);

  return (
    <div className="w-full bg-[#000000] text-[#F4F4F5] font-sans selection:bg-white/20 selection:text-white">
      {/* 3. FIXED PREMIUM NAVIGATION BAR */}
      <header
        className={`fixed top-0 left-0 right-0 z-50 transition-all duration-300 ${
          navScrolled
            ? 'bg-black/90 backdrop-blur-md border-b border-[#1E1E22] shadow-2xl py-3'
            : 'bg-black/40 backdrop-blur-sm border-b border-white/5 py-4'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between">
          {/* Left: Indexa Capital Logo & Wordmark */}
          <div
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-3 cursor-pointer group select-none"
          >
            <img
              src="/logo.jpeg"
              alt="Indexa Capital"
              className="h-8 w-auto rounded-lg object-contain border border-[#2E2E34] transition group-hover:border-white/40"
            />
            <div>
              <span className="font-bold text-sm tracking-tight text-white block">
                INDEXA CAPITAL
              </span>
              <span className="text-[9px] uppercase tracking-wider text-[#71717A] block font-medium">
                Digital Wealth Custody
              </span>
            </div>
          </div>

          {/* Center Nav Links */}
          <nav className="hidden md:flex items-center gap-7 text-xs font-medium text-[#A1A1AA]">
            <button
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="hover:text-white transition cursor-pointer"
            >
              Overview
            </button>
            <button
              onClick={() => scrollToSection('plans')}
              className="hover:text-white transition cursor-pointer"
            >
              Investment Plans
            </button>
            <button
              onClick={() => scrollToSection('how-it-works')}
              className="hover:text-white transition cursor-pointer"
            >
              How It Works
            </button>
            <button
              onClick={() => scrollToSection('about')}
              className="hover:text-white transition cursor-pointer"
            >
              About Us
            </button>
            <button
              onClick={() => scrollToSection('faq')}
              className="hover:text-white transition cursor-pointer"
            >
              FAQ
            </button>
          </nav>

          {/* Right Action Controls */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => {
                setAuthMode('login');
                setAuthModalOpen(true);
              }}
              className="text-xs text-[#D4D4D8] hover:text-white px-3.5 py-2 rounded-xl transition font-medium cursor-pointer"
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => onEnterApp()}
              className="text-xs bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] font-bold px-4 sm:px-5 py-2 rounded-xl transition shadow-lg shadow-white/10 flex items-center gap-1.5 cursor-pointer active:scale-95"
            >
              <span>Get Started</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* 1. CINEMATIC VIDEO EXPERIENCE & 4. SCROLL-BASED SECTIONS (480vh) */}
      <section
        ref={scrollContainerRef}
        className="relative w-full h-[480vh] bg-black"
        id="hero-video-experience"
      >
        {/* Sticky 100vh Viewport Container */}
        <div className="sticky top-0 h-[100dvh] w-full overflow-hidden bg-black flex items-center justify-center">
          
          {/* Background Video Player with RequestAnimationFrame Scrubbing */}
          <div className="absolute inset-0 w-full h-full flex items-center justify-center bg-black">
            {!videoError ? (
              <video
                ref={videoRef}
                key={activeVideoSrc}
                src={activeVideoSrc}
                playsInline
                muted
                preload="auto"
                controls={false}
                autoPlay={false}
                loop={false}
                onLoadedMetadata={handleLoadedMetadata}
                onLoadedData={handleLoadedMetadata}
                onCanPlay={handleLoadedMetadata}
                onSeeking={() => {
                  isSeekingRef.current = true;
                }}
                onSeeked={handleSeeked}
                onError={handleVideoError}
                className="w-full h-full object-cover pointer-events-none select-none transition-opacity duration-700"
                style={{
                  opacity: videoLoaded ? 1 : 0,
                  transform: 'translateZ(0)',
                  willChange: 'transform',
                }}
              />
            ) : null}

            {/* Subtle Cinematic Loading State */}
            {!videoLoaded && !videoError && (
              <div className="absolute inset-0 bg-black flex items-center justify-center z-10 animate-pulse">
                <div className="text-center space-y-2">
                  <div className="w-8 h-8 border-2 border-[#242428] border-t-white rounded-full animate-spin mx-auto" />
                  <p className="text-xs text-[#8E8E93] tracking-widest uppercase">
                    Initializing Cinematic Reel...
                  </p>
                </div>
              </div>
            )}

            {/* High-Tech Fallback Stage if video is buffering or video files are pending */}
            {videoError && (
              <div className="absolute inset-0 w-full h-full flex items-center justify-center bg-radial from-[#121217] via-[#08080A] to-[#000000] p-6 text-center select-none overflow-hidden">
                {/* Subtle Ambient Grid */}
                <div className="absolute inset-0 bg-[linear-gradient(to_right,#141418_1px,transparent_1px),linear-gradient(to_bottom,#141418_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_50%,#000_70%,transparent_100%)] opacity-30 pointer-events-none" />

                {/* Center Character Phone Preview Stage */}
                <div className="relative z-10 max-w-sm w-full mx-auto p-6 rounded-3xl bg-[#0D0D10]/80 border border-[#242428] shadow-2xl backdrop-blur-xl">
                  <div className="w-12 h-12 rounded-2xl bg-[#1C1C22] border border-[#2E2E34] flex items-center justify-center mx-auto mb-3 shadow-inner">
                    <img src="/logo.jpeg" alt="Indexa" className="w-8 h-8 rounded-lg object-cover" />
                  </div>
                  <span className="text-[10px] uppercase font-bold text-[#4ADE80] tracking-wider block mb-1">
                    Indexa Capital Dashboard
                  </span>
                  <div className="text-3xl font-extrabold text-white tracking-tight tabular-nums">
                    $12,000.00
                  </div>
                  <div className="flex items-center justify-center gap-1.5 text-xs text-[#4ADE80] mt-1 font-semibold">
                    <TrendingUp className="w-3.5 h-3.5" />
                    <span>+5.00% Daily Fixed Returns Active</span>
                  </div>
                  <div className="mt-4 pt-3 border-t border-[#1F1F24] text-[11px] text-[#71717A] space-y-2">
                    <p>Place <code className="text-white bg-[#1C1C22] px-1.5 py-0.5 rounded">indexa-hero.mp4</code> in the <code className="text-white bg-[#1C1C22] px-1.5 py-0.5 rounded">public/videos/</code> folder, or test live below:</p>
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#1C1C22] hover:bg-[#25252C] border border-[#2E2E34] text-white text-xs font-semibold cursor-pointer transition active:scale-95 shadow-md">
                      <span>Load Local Video File</span>
                      <input
                        type="file"
                        accept="video/mp4,video/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleVideoFileSelected(file);
                        }}
                      />
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* Dark Vignette Overlay for Crisp Text Contrast */}
            <div className="absolute inset-0 pointer-events-none bg-gradient-to-r from-black/85 via-black/40 to-transparent md:w-3/5" />
            <div className="absolute inset-0 pointer-events-none bg-gradient-to-t from-black via-transparent to-black/60" />
          </div>

          {/* SECTION 1 — HERO (0% to 22% Scroll Progress) */}
          <div
            className={`absolute left-0 right-0 max-w-7xl mx-auto px-4 sm:px-8 z-20 pointer-events-none transition-all duration-500 ease-out ${
              scrollProgress <= 0.22
                ? 'opacity-100 translate-y-0'
                : 'opacity-0 -translate-y-8 pointer-events-none'
            }`}
          >
            <div className="max-w-xl pointer-events-auto">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#141416]/90 border border-[#2E2E34] text-[11px] font-semibold text-[#D4D4D8] mb-4 shadow-lg backdrop-blur-md">
                <span className="w-2 h-2 rounded-full bg-[#4ADE80] animate-pulse" />
                <span>5% Daily ROI • Multi-Chain Term Custody</span>
              </div>

              <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold text-white tracking-tight leading-[1.08] mb-4">
                Invest Smarter.
                <br />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-white via-[#EAEAEA] to-[#8E8E93]">
                  Build Your Future.
                </span>
              </h1>

              <p className="text-sm sm:text-base text-[#A1A1AA] leading-relaxed mb-6 max-w-lg">
                Discover a smarter approach to managing your investments with Indexa Capital. Fixed-term cycles powered by automated daily returns and instant multi-chain settlements.
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => scrollToSection('plans')}
                  className="bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] font-bold px-6 py-3 rounded-xl text-xs sm:text-sm transition shadow-xl active:scale-95 cursor-pointer flex items-center gap-2"
                >
                  <span>Explore Investment Plans</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => onEnterApp()}
                  className="bg-[#141416]/80 hover:bg-[#1E1E22] text-white border border-[#2E2E34] font-semibold px-5 py-3 rounded-xl text-xs sm:text-sm transition backdrop-blur-md active:scale-95 cursor-pointer flex items-center gap-2"
                >
                  <span>Get Started</span>
                </button>
              </div>

              {/* Scroll down prompt */}
              <div className="mt-10 flex items-center gap-2 text-[11px] text-[#71717A]">
                <div className="w-4 h-6 rounded-full border border-[#3E3E46] flex items-start justify-center p-1">
                  <div className="w-1 h-1.5 rounded-full bg-[#EAEAEA] animate-bounce" />
                </div>
                <span>Scroll down to control the video reel</span>
              </div>
            </div>
          </div>

          {/* SECTION 2 — THE EXPERIENCE (25% to 47% Scroll Progress) */}
          <div
            className={`absolute left-0 right-0 max-w-7xl mx-auto px-4 sm:px-8 z-20 pointer-events-none transition-all duration-500 ease-out ${
              scrollProgress >= 0.24 && scrollProgress <= 0.48
                ? 'opacity-100 translate-y-0'
                : scrollProgress < 0.24
                ? 'opacity-0 translate-y-8 pointer-events-none'
                : 'opacity-0 -translate-y-8 pointer-events-none'
            }`}
          >
            <div className="max-w-xl pointer-events-auto">
              <span className="text-xs uppercase tracking-widest text-[#4ADE80] font-bold block mb-2">
                02 / THE EXPERIENCE
              </span>

              <h2 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight leading-tight mb-4">
                Your Financial Journey.
                <br />
                <span className="text-[#8E8E93]">Simplified.</span>
              </h2>

              <p className="text-sm sm:text-base text-[#A1A1AA] leading-relaxed mb-6 max-w-lg">
                Experience a modern investment platform designed to put account visibility, investment management, and portfolio tracking at your fingertips.
              </p>

              {/* 3 Clean Highlights (Zero-Pill Minimalist Aesthetic) */}
              <div className="space-y-3">
                <div className="flex items-center gap-3 p-3 rounded-2xl bg-[#0D0D10]/80 border border-[#222226] backdrop-blur-md max-w-md">
                  <span className="w-8 h-8 rounded-xl bg-[#17171C] border border-[#2E2E34] flex items-center justify-center text-[#4ADE80] shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className="text-xs font-bold text-white">Intuitive Dashboard</h3>
                    <p className="text-[11px] text-[#8E8E93]">Clean portfolio analytics with live daily yield counters.</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-3 rounded-2xl bg-[#0D0D10]/80 border border-[#222226] backdrop-blur-md max-w-md">
                  <span className="w-8 h-8 rounded-xl bg-[#17171C] border border-[#2E2E34] flex items-center justify-center text-[#4ADE80] shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className="text-xs font-bold text-white">Account Management</h3>
                    <p className="text-[11px] text-[#8E8E93]">Dedicated crypto addresses for USDT TRC20 and Base USDC.</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-3 rounded-2xl bg-[#0D0D10]/80 border border-[#222226] backdrop-blur-md max-w-md">
                  <span className="w-8 h-8 rounded-xl bg-[#17171C] border border-[#2E2E34] flex items-center justify-center text-[#4ADE80] shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                  <div>
                    <h3 className="text-xs font-bold text-white">Investment Tracking</h3>
                    <p className="text-[11px] text-[#8E8E93]">Cycle countdowns, automated principal refunds, and payout logs.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 3 — INVESTMENT MANAGEMENT (50% to 72% Scroll Progress) */}
          <div
            className={`absolute left-0 right-0 max-w-7xl mx-auto px-4 sm:px-8 z-20 pointer-events-none transition-all duration-500 ease-out ${
              scrollProgress >= 0.49 && scrollProgress <= 0.73
                ? 'opacity-100 translate-y-0'
                : scrollProgress < 0.49
                ? 'opacity-0 translate-y-8 pointer-events-none'
                : 'opacity-0 -translate-y-8 pointer-events-none'
            }`}
          >
            <div className="max-w-xl pointer-events-auto">
              <span className="text-xs uppercase tracking-widest text-[#4ADE80] font-bold block mb-2">
                03 / INVESTMENT MANAGEMENT
              </span>

              <h2 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight leading-tight mb-4">
                Everything You Need.
                <br />
                <span className="text-[#8E8E93]">One Dashboard.</span>
              </h2>

              <p className="text-sm sm:text-base text-[#A1A1AA] leading-relaxed mb-6 max-w-lg">
                Monitor your account, explore investment opportunities, and manage your portfolio through one streamlined experience with institutional precision.
              </p>

              {/* 4 Feature Highlights with Restrained Emerald Accents */}
              <div className="grid grid-cols-2 gap-3 max-w-lg">
                <div className="p-3.5 rounded-2xl bg-[#0D0D10]/80 border border-[#242428] backdrop-blur-md">
                  <span className="text-xs font-bold text-white block mb-0.5">Real-time Account Overview</span>
                  <span className="text-[11px] text-[#8E8E93] leading-snug block">Instant balance reconciliation and live equity tracking.</span>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#0D0D10]/80 border border-[#242428] backdrop-blur-md">
                  <span className="text-xs font-bold text-white block mb-0.5">Investment Plan Management</span>
                  <span className="text-[11px] text-[#8E8E93] leading-snug block">10D, 20D, 30D, and 40D fixed-term positions.</span>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#0D0D10]/80 border border-[#242428] backdrop-blur-md">
                  <span className="text-xs font-bold text-white block mb-0.5">Transaction History</span>
                  <span className="text-[11px] text-[#8E8E93] leading-snug block">Complete ledger of deposits, daily yields, and withdrawals.</span>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#0D0D10]/80 border border-[#242428] backdrop-blur-md">
                  <span className="text-xs font-bold text-[#4ADE80] block mb-0.5">Account Activity & Clearance</span>
                  <span className="text-[11px] text-[#8E8E93] leading-snug block">0% surcharge settlement into external wallets.</span>
                </div>
              </div>
            </div>
          </div>

          {/* SECTION 4 — FINAL HERO (75% to 100% Scroll Progress) */}
          <div
            className={`absolute left-0 right-0 max-w-7xl mx-auto px-4 sm:px-8 z-20 pointer-events-none transition-all duration-500 ease-out ${
              scrollProgress >= 0.74
                ? 'opacity-100 translate-y-0'
                : 'opacity-0 translate-y-8 pointer-events-none'
            }`}
          >
            <div className="max-w-xl pointer-events-auto">
              <span className="text-xs uppercase tracking-widest text-[#4ADE80] font-bold block mb-2">
                04 / TAKE CONTROL
              </span>

              <h2 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold text-white tracking-tight leading-tight mb-4">
                Take Control of Your
                <br />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-white via-[#EAEAEA] to-[#8E8E93]">
                  Investment Journey.
                </span>
              </h2>

              <p className="text-sm sm:text-base text-[#A1A1AA] leading-relaxed mb-6 max-w-lg">
                Discover the Indexa Capital experience. Join our global institutional client network and activate your first fixed-term position today.
              </p>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onEnterApp()}
                  className="bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] font-bold px-7 py-3.5 rounded-xl text-sm transition shadow-2xl shadow-white/20 active:scale-95 cursor-pointer flex items-center gap-2"
                >
                  <span>Explore Indexa Capital</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => scrollToSection('plans')}
                  className="bg-[#141416]/80 hover:bg-[#1E1E22] text-white border border-[#2E2E34] font-semibold px-5 py-3.5 rounded-xl text-sm transition backdrop-blur-md active:scale-95 cursor-pointer flex items-center gap-2"
                >
                  <span>View All Plans</span>
                  <ChevronDown className="w-4 h-4 text-[#8E8E93]" />
                </button>
              </div>
            </div>
          </div>

          {/* Bottom Progress Bar Indicator */}
          <div className="absolute bottom-4 left-4 right-4 max-w-md mx-auto z-30 pointer-events-none">
            <div className="flex items-center justify-between text-[10px] text-[#71717A] mb-1 font-mono">
              <span>REEL SEQUENCE</span>
              <span>{Math.round(scrollProgress * 100)}%</span>
            </div>
            <div className="w-full h-1 bg-[#1C1C22] rounded-full overflow-hidden">
              <div
                className="h-full bg-white transition-all duration-75 ease-out"
                style={{ width: `${scrollProgress * 100}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 5. BELOW-THE-FOLD CONTENT */}

      {/* SECTION 5A: INTERACTIVE INVESTMENT PLANS */}
      <section id="plans" className="py-20 sm:py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-t border-[#1C1C22]">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="p-1 rounded-lg bg-[#141416] text-[#4ADE80] border border-[#242428]">
                <TrendingUp className="w-4 h-4" />
              </span>
              <span className="text-xs uppercase tracking-wider text-[#4ADE80] font-bold">
                Fixed-Term Cycles
              </span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
              Institutional Investment Plans
            </h2>
            <p className="text-xs sm:text-sm text-[#8E8E93] mt-1.5 max-w-xl">
              Transparent fixed cycles featuring automated 5% daily returns credited directly to your investor wallet, with 100% principal return at maturity.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onOpenPlans()}
            className="text-xs bg-[#17171A] hover:bg-[#222226] text-white border border-[#2E2E34] px-4 py-2.5 rounded-xl transition font-medium self-start md:self-auto flex items-center gap-1.5 cursor-pointer"
          >
            <span>Open in Dashboard</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* 4 Cards Grid (10D Lite, 20D Standard, 30D Pro, 40D VIP) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
          {ALL_INVESTMENT_PLANS.slice(0, 4).map((plan) => {
            const isVip = plan.isUnlimitedMax;
            const isPro = plan.durationDays === 30;

            return (
              <div
                key={plan.planId}
                onClick={() => {
                  setSelectedPlanForCalc(plan);
                  onOpenPlans(plan.planId);
                }}
                className={`p-5 rounded-3xl border transition-all duration-200 cursor-pointer flex flex-col justify-between group active:scale-[0.99] hover:shadow-2xl ${
                  isVip
                    ? 'bg-gradient-to-br from-[#1C170E] via-[#141416] to-[#0E0E10] border-amber-500/40 hover:border-amber-400'
                    : isPro
                    ? 'bg-gradient-to-br from-[#151121] via-[#141416] to-[#0E0E10] border-purple-500/40 hover:border-purple-400'
                    : 'bg-[#101012] border-[#222226] hover:border-[#38383E]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1 mb-2">
                    <span className="text-xs font-bold text-white group-hover:text-white transition">
                      {plan.name}
                    </span>
                    <span className="text-[10px] text-[#A1A1AA] bg-[#1C1C1F] px-2 py-0.5 rounded-full border border-[#2A2A30]">
                      {plan.durationDays} Days
                    </span>
                  </div>

                  <div className="my-4">
                    <span className="text-3xl font-extrabold text-white tracking-tight">5%</span>
                    <span className="text-xs text-[#8E8E93] font-semibold ml-1 uppercase">Daily ROI</span>
                    <div className="text-[11px] font-bold text-[#4ADE80] mt-0.5">
                      +{plan.totalRoiPercent}% Total Return
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs text-[#8E8E93] pt-2 border-t border-[#1F1F24]">
                    <div className="flex justify-between">
                      <span>Minimum:</span>
                      <span className="text-white font-medium">${plan.minimumAmount.toLocaleString()}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Maximum:</span>
                      <span className="text-white font-medium">
                        {plan.isUnlimitedMax ? 'Unlimited' : `$${plan.maximumAmount.toLocaleString()}`}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Principal:</span>
                      <span className="text-[#4ADE80] font-medium">100% Refunded</span>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  className="mt-5 w-full bg-[#1C1C20] group-hover:bg-[#EAEAEA] group-hover:text-[#0A0A0B] text-white py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5"
                >
                  <span>Select {plan.durationDays}D Plan</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Live Interactive Profit Calculator */}
        <div className="bg-[#0E0E11] border border-[#242428] rounded-3xl p-6 sm:p-8 shadow-2xl">
          <div className="flex items-center gap-2 mb-4">
            <Calculator className="w-4 h-4 text-[#4ADE80]" />
            <h3 className="text-base sm:text-lg font-bold text-white tracking-tight">
              Interactive Return Estimator
            </h3>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            {/* Input Controls */}
            <div className="lg:col-span-6 space-y-4">
              <div>
                <label className="text-xs text-[#8E8E93] block mb-1.5 font-medium">
                  Select Investment Plan
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {ALL_INVESTMENT_PLANS.slice(0, 4).map((p) => (
                    <button
                      key={p.planId}
                      type="button"
                      onClick={() => setSelectedPlanForCalc(p)}
                      className={`p-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                        selectedPlanForCalc.planId === p.planId
                          ? 'bg-white text-black border-white shadow-md'
                          : 'bg-[#141416] text-[#A1A1AA] border-[#222226] hover:text-white'
                      }`}
                    >
                      {p.durationDays} Days
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs text-[#8E8E93] mb-1.5">
                  <span>Investment Principal (USD)</span>
                  <span className="text-white font-bold">${calcAmount.toLocaleString()}</span>
                </div>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-[#71717A]">$</span>
                  <input
                    type="number"
                    min={selectedPlanForCalc.minimumAmount}
                    max={selectedPlanForCalc.isUnlimitedMax ? 1000000 : selectedPlanForCalc.maximumAmount}
                    step={100}
                    value={calcAmount}
                    onChange={(e) => setCalcAmount(Number(e.target.value) || 0)}
                    className="w-full bg-[#141416] border border-[#242428] rounded-xl py-2.5 pl-8 pr-4 text-sm font-bold text-white focus:outline-none focus:border-white transition tabular-nums"
                  />
                </div>
              </div>

              {/* Quick Preset Buttons */}
              <div className="grid grid-cols-4 gap-2">
                {[500, 1000, 5000, 10000].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setCalcAmount(amt)}
                    className="py-1.5 rounded-lg bg-[#141416] hover:bg-[#1C1C1F] border border-[#222226] text-[11px] font-medium text-[#D4D4D8] transition cursor-pointer"
                  >
                    ${amt.toLocaleString()}
                  </button>
                ))}
              </div>
            </div>

            {/* Calculated Breakdown Display */}
            <div className="lg:col-span-6 bg-[#141416] border border-[#242428] rounded-2xl p-5 sm:p-6 space-y-3">
              <div className="flex justify-between items-center text-xs pb-2 border-b border-[#1F1F24]">
                <span className="text-[#8E8E93]">Daily Accrual (5%):</span>
                <span className="text-sm font-bold text-[#4ADE80] tabular-nums">
                  +${calcOutput.dailyProfit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / day
                </span>
              </div>

              <div className="flex justify-between items-center text-xs pb-2 border-b border-[#1F1F24]">
                <span className="text-[#8E8E93]">Payout Cycle:</span>
                <span className="text-white font-medium">
                  {selectedPlanForCalc.cyclesTotal} Times ({selectedPlanForCalc.durationDays} Calendar Days)
                </span>
              </div>

              <div className="flex justify-between items-center text-xs pb-2 border-b border-[#1F1F24]">
                <span className="text-[#8E8E93]">Total Net Yield ({selectedPlanForCalc.totalRoiPercent}%):</span>
                <span className="text-white font-bold tabular-nums">
                  +${calcOutput.totalProfit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>

              <div className="flex justify-between items-center text-xs pb-2 border-b border-[#1F1F24]">
                <span className="text-[#8E8E93]">Principal Return:</span>
                <span className="text-white font-medium">
                  ${calcAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (100% Refunded)
                </span>
              </div>

              <div className="flex justify-between items-center pt-1 text-sm font-bold">
                <span className="text-white">Total Expected Payout:</span>
                <span className="text-xl sm:text-2xl text-white font-extrabold tabular-nums">
                  ${calcOutput.totalMaturityPayout.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>

              <button
                type="button"
                onClick={() => onOpenPlans(selectedPlanForCalc.planId)}
                className="w-full mt-3 bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 cursor-pointer shadow-lg active:scale-95"
              >
                <span>Activate {selectedPlanForCalc.name}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 5B: HOW IT WORKS (4-STEP WORKFLOW) */}
      <section id="how-it-works" className="py-20 sm:py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-t border-[#1C1C22]">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <span className="text-xs uppercase tracking-widest text-[#4ADE80] font-bold block mb-2">
            Execution Roadmap
          </span>
          <h2 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
            How Indexa Capital Works
          </h2>
          <p className="text-xs sm:text-sm text-[#8E8E93] mt-2">
            Automated multi-chain asset allocation built for institutions, partners, and discerning capital allocators.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-6 rounded-3xl bg-[#0D0D10] border border-[#222226] relative">
            <span className="text-3xl font-extrabold text-[#2A2A32] block mb-3 font-mono">01</span>
            <h3 className="text-sm font-bold text-white mb-1.5">Open Investor Account</h3>
            <p className="text-xs text-[#8E8E93] leading-relaxed">
              Create an institutional account or sign in with Google. Dedicated cryptocurrency addresses are provisioned on-chain instantly.
            </p>
          </div>

          <div className="p-6 rounded-3xl bg-[#0D0D10] border border-[#222226] relative">
            <span className="text-3xl font-extrabold text-[#2A2A32] block mb-3 font-mono">02</span>
            <h3 className="text-sm font-bold text-white mb-1.5">Deposit Inbound Capital</h3>
            <p className="text-xs text-[#8E8E93] leading-relaxed">
              Fund your balance using USDT (TRC20), Base USDC, Bitcoin, Ethereum, Solana, or Tron with 0% institutional surcharge.
            </p>
          </div>

          <div className="p-6 rounded-3xl bg-[#0D0D10] border border-[#222226] relative">
            <span className="text-3xl font-extrabold text-[#2A2A32] block mb-3 font-mono">03</span>
            <h3 className="text-sm font-bold text-white mb-1.5">Select Term Cycle</h3>
            <p className="text-xs text-[#8E8E93] leading-relaxed">
              Choose your fixed-term allocation (10, 20, 30, or 40 days). Daily 5% returns start accruing automatically upon confirmation.
            </p>
          </div>

          <div className="p-6 rounded-3xl bg-[#0D0D10] border border-[#222226] relative">
            <span className="text-3xl font-extrabold text-[#2A2A32] block mb-3 font-mono">04</span>
            <h3 className="text-sm font-bold text-white mb-1.5">Instant Settlement</h3>
            <p className="text-xs text-[#8E8E93] leading-relaxed">
              Withdraw available returns and returned principal directly to your external TRC20 or Base USDC wallet anytime with zero hold.
            </p>
          </div>
        </div>
      </section>

      {/* SECTION 5C: PLATFORM SECURITY & ARCHITECTURE */}
      <section id="about" className="py-20 sm:py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto border-t border-[#1C1C22]">
        <div className="bg-gradient-to-br from-[#121217] via-[#0E0E11] to-[#0A0A0C] border border-[#242428] rounded-3xl p-6 sm:p-12 shadow-2xl">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-7 space-y-4">
              <span className="text-xs uppercase tracking-widest text-[#4ADE80] font-bold block">
                Digital Asset Architecture
              </span>
              <h2 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight">
                Enterprise Multi-Chain Custody & Autonomous Execution
              </h2>
              <p className="text-xs sm:text-sm text-[#A1A1AA] leading-relaxed">
                Indexa Capital combines enterprise multi-signature cold storage with automated daily yield clearing. Our settlement protocol guarantees instantaneous reconciliation across Tron and Base networks without third-party delay.
              </p>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <div className="flex items-center gap-2.5 text-xs text-white">
                  <ShieldCheck className="w-4 h-4 text-[#4ADE80] shrink-0" />
                  <span>256-Bit SSL Ledger Encryption</span>
                </div>
                <div className="flex items-center gap-2.5 text-xs text-white">
                  <ShieldCheck className="w-4 h-4 text-[#4ADE80] shrink-0" />
                  <span>0% Payout Surcharge Guarantee</span>
                </div>
                <div className="flex items-center gap-2.5 text-xs text-white">
                  <ShieldCheck className="w-4 h-4 text-[#4ADE80] shrink-0" />
                  <span>Strict USDT TRC20 & Base USDC Clearance</span>
                </div>
                <div className="flex items-center gap-2.5 text-xs text-white">
                  <ShieldCheck className="w-4 h-4 text-[#4ADE80] shrink-0" />
                  <span>24/7 Autonomous Return Processing</span>
                </div>
              </div>

              <div className="pt-4 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => onEnterApp()}
                  className="bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] font-bold px-6 py-2.5 rounded-xl text-xs transition shadow-md active:scale-95 cursor-pointer"
                >
                  Enter Investor Portal
                </button>
              </div>
            </div>

            {/* Architecture Stat Metric Cards */}
            <div className="lg:col-span-5 grid grid-cols-2 gap-3">
              <div className="p-4 rounded-2xl bg-[#08080A] border border-[#222226] text-left">
                <span className="text-[11px] text-[#71717A] block font-medium">Daily Fixed Yield</span>
                <span className="text-2xl font-extrabold text-white tabular-nums block mt-1">5.00%</span>
                <span className="text-[10px] text-[#4ADE80] mt-0.5 block">Automated Daily</span>
              </div>
              <div className="p-4 rounded-2xl bg-[#08080A] border border-[#222226] text-left">
                <span className="text-[11px] text-[#71717A] block font-medium">Referral Commission</span>
                <span className="text-2xl font-extrabold text-[#4ADE80] tabular-nums block mt-1">10.00%</span>
                <span className="text-[10px] text-[#71717A] mt-0.5 block">Instant Direct Payout</span>
              </div>
              <div className="p-4 rounded-2xl bg-[#08080A] border border-[#222226] text-left">
                <span className="text-[11px] text-[#71717A] block font-medium">Settlement Speed</span>
                <span className="text-2xl font-extrabold text-white tabular-nums block mt-1">&lt; 15 min</span>
                <span className="text-[10px] text-[#71717A] mt-0.5 block">Blockchain Dispatched</span>
              </div>
              <div className="p-4 rounded-2xl bg-[#08080A] border border-[#222226] text-left">
                <span className="text-[11px] text-[#71717A] block font-medium">Custody Surcharge</span>
                <span className="text-2xl font-extrabold text-white tabular-nums block mt-1">0.00%</span>
                <span className="text-[10px] text-[#4ADE80] mt-0.5 block">Zero Platform Fee</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 5D: VERIFIED FAQ */}
      <section id="faq" className="py-20 sm:py-24 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto border-t border-[#1C1C22]">
        <div className="text-center mb-12">
          <span className="text-xs uppercase tracking-widest text-[#4ADE80] font-bold block mb-2">
            Institutional Clarification
          </span>
          <h2 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
            Frequently Asked Questions
          </h2>
        </div>

        <div className="space-y-3">
          {QUANTUM_FAQS.map((faq, idx) => {
            const isOpen = openFaqIndex === idx;
            return (
              <div
                key={idx}
                className="rounded-2xl bg-[#0D0D10] border border-[#222226] overflow-hidden transition"
              >
                <button
                  type="button"
                  onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                  className="w-full p-4 sm:p-5 text-left flex items-center justify-between gap-3 text-xs sm:text-sm font-bold text-white hover:text-[#4ADE80] transition cursor-pointer"
                >
                  <span>{faq.question}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-[#8E8E93] transition-transform duration-200 shrink-0 ${
                      isOpen ? 'rotate-180 text-white' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-4 sm:px-5 pb-5 text-xs text-[#A1A1AA] leading-relaxed border-t border-[#1F1F24] pt-3">
                    {faq.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 6. GLOBAL FOOTER */}
      <footer className="border-t border-[#1C1C22] bg-[#050507] py-12 px-4 sm:px-6 lg:px-8 text-xs text-[#71717A]">
        <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 mb-10">
          <div>
            <div className="flex items-center gap-2.5 mb-3">
              <img
                src="/logo.jpeg"
                alt="Indexa Capital"
                className="h-7 w-auto rounded-lg object-contain border border-[#2E2E34]"
              />
              <span className="font-bold text-sm text-white">INDEXA CAPITAL</span>
            </div>
            <p className="text-[11px] leading-relaxed text-[#8E8E93]">
              Premier multi-chain fixed-term wealth management and daily automated yields across 10 to 40-day cycles.
            </p>
          </div>

          <div>
            <span className="text-white font-bold text-xs block mb-3">Platform Navigation</span>
            <ul className="space-y-2 text-[11px]">
              <li>
                <button onClick={() => scrollToSection('plans')} className="hover:text-white transition cursor-pointer">
                  5% Daily Investment Plans
                </button>
              </li>
              <li>
                <button onClick={() => onEnterApp()} className="hover:text-white transition cursor-pointer">
                  Investor Dashboard
                </button>
              </li>
              <li>
                <button onClick={() => onOpenDeposit()} className="hover:text-white transition cursor-pointer">
                  Instant Crypto Deposit
                </button>
              </li>
              <li>
                <button onClick={() => onOpenWithdraw()} className="hover:text-white transition cursor-pointer">
                  Withdraw Funds (TRC20 & Base)
                </button>
              </li>
            </ul>
          </div>

          <div>
            <span className="text-white font-bold text-xs block mb-3">Settlement Protocols</span>
            <ul className="space-y-2 text-[11px]">
              <li>Tether USD (Tron TRC20)</li>
              <li>USD Coin (Base Network)</li>
              <li>Bitcoin Network (BTC)</li>
              <li>Ethereum Mainnet (ETH)</li>
              <li>Solana High-Speed Layer (SOL)</li>
            </ul>
          </div>

          <div>
            <span className="text-white font-bold text-xs block mb-3">Security & Compliance</span>
            <p className="text-[11px] text-[#8E8E93] leading-relaxed mb-3">
              Cryptocurrency positions are custodied in multi-sig cold storage architecture with continuous ledger reconciliation.
            </p>
            <div className="inline-flex items-center gap-1.5 text-[10px] text-[#4ADE80] bg-[#142318] border border-[#1E3A24] px-2.5 py-1 rounded-full">
              <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80]" />
              <span>Institutional Gateways Operational</span>
            </div>
          </div>
        </div>

        <div className="max-w-7xl mx-auto pt-6 border-t border-[#141418] flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px]">
          <span>© 2026 Indexa Capital (indexacapitaltrades.com). All rights reserved.</span>
          <div className="flex items-center gap-4">
            <span className="hover:text-white transition cursor-pointer">Terms of Service</span>
            <span className="hover:text-white transition cursor-pointer">Privacy & Custody Policy</span>
            <span className="hover:text-white transition cursor-pointer">Disclosures</span>
          </div>
        </div>
      </footer>

      {/* Global Auth Modal */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={() => {
          onEnterApp();
        }}
        initialMode={authMode}
      />
    </div>
  );
};
