import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  ArrowRight,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

interface LandingViewProps {
  onEnterApp: () => void;
  onOpenPlans: (planId?: string) => void;
  onNavigatePage: (tab: string) => void;
  onOpenAuth?: (mode?: 'login' | 'register') => void;
}

interface DecodedSequence {
  blobs: Blob[];
  frameCount: number;
  width: number;
  height: number;
}

export const LandingView: React.FC<LandingViewProps> = ({
  onEnterApp,
  onOpenPlans,
  onNavigatePage,
  onOpenAuth,
}) => {
  const { firebaseUser } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Viewport & Motion Preferences
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [entered, setEntered] = useState(false);

  // Frame Sequence State
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const progressTextRef = useRef<HTMLSpanElement>(null);

  const [loadPercent, setLoadPercent] = useState(0);
  const [sequenceReady, setSequenceReady] = useState(false);
  const [fallbackMode, setFallbackMode] = useState(false);
  const [loaderDismissed, setLoaderDismissed] = useState(false);
  const [navScrolled, setNavScrolled] = useState(false);

  // Beat index for non-obstructive corner captions:
  // 0: Intro (0-14% on mobile, 0-18% on desktop)
  // 1: Clear animation / subtle mid-beat on desktop (14-82% on mobile stays completely clear!)
  // 2: Desktop mid caption (36-56%)
  // 3: Final Hero CTA (82-100%)
  const [activeBeat, setActiveBeat] = useState<0 | 1 | 2 | 3>(0);

  // High-frequency refs (no React re-renders during scroll)
  const targetProgressRef = useRef(0);
  const currentProgressRef = useRef(0);
  const lastDrawnFrameRef = useRef(-1);
  const rafIdRef = useRef<number | null>(null);

  // Sliding-window LRU ImageBitmap cache (keeps mobile GPU memory lean ~55MB)
  const sequenceRef = useRef<DecodedSequence | null>(null);
  const bitmapCacheRef = useRef<Map<number, ImageBitmap>>(new Map());
  const decodingSetRef = useRef<Set<number>>(new Set());
  const posterBitmapRef = useRef<ImageBitmap | null>(null);

  const isContentReady = sequenceReady || fallbackMode;

  // Detect mobile & reduced motion
  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 768);
    };
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const checkMotion = () => setPrefersReducedMotion(motionQuery.matches);

    checkMobile();
    checkMotion();
    window.addEventListener('resize', checkMobile, { passive: true });
    motionQuery.addEventListener('change', checkMotion);

    return () => {
      window.removeEventListener('resize', checkMobile);
      motionQuery.removeEventListener('change', checkMotion);
    };
  }, []);

  // Blank screen with loading animation while frames sync, then smoothly reveal landing page
  useEffect(() => {
    if (!isContentReady) {
      setLoaderDismissed(false);
      setEntered(false);
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prevOverflow || '';
      };
    }

    document.body.style.overflow = '';
    const r1 = requestAnimationFrame(() => {
      requestAnimationFrame(() => setEntered(true));
    });
    const timer = window.setTimeout(() => {
      setLoaderDismissed(true);
    }, 500);

    return () => {
      cancelAnimationFrame(r1);
      window.clearTimeout(timer);
    };
  }, [isContentReady]);

  const bundleUrl = isMobile
    ? '/videos/mobile-frames.bin?v=2'
    : '/videos/hero-frames.bin?v=2';
  const posterUrl = isMobile
    ? '/videos/indexa-mobile-poster.webp'
    : '/videos/indexa-hero-poster.webp';
  const fallbackVideoUrl = isMobile
    ? '/videos/indexa-mobile.mp4'
    : '/videos/indexa-hero.mp4';

  // Helper: Draw a bitmap onto canvas with crisp high-DPR object-cover focal centering
  const drawBitmapCover = useCallback((bitmap: ImageBitmap) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const displayW = canvas.clientWidth;
    const displayH = canvas.clientHeight;
    if (displayW === 0 || displayH === 0) return;

    const targetW = Math.round(displayW * dpr);
    const targetH = Math.round(displayH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const imgW = bitmap.width;
    const imgH = bitmap.height;
    const scale = Math.max(targetW / imgW, targetH / imgH);
    const drawW = imgW * scale;
    const drawH = imgH * scale;
    // Center horizontally, keep slightly upper-biased vertically so character face & phone are never clipped
    const dx = (targetW - drawW) * 0.5;
    const dy = (targetH - drawH) * 0.42;

    ctx.drawImage(bitmap, dx, dy, drawW, drawH);
  }, []);

  // Decode a single frame index into the bounded LRU cache
  const decodeFrame = useCallback(
    (idx: number, isPriority = false) => {
      const seq = sequenceRef.current;
      if (!seq || idx < 0 || idx >= seq.frameCount) return;
      if (bitmapCacheRef.current.has(idx) || decodingSetRef.current.has(idx)) return;

      decodingSetRef.current.add(idx);
      const blob = seq.blobs[idx];

      createImageBitmap(blob)
        .then((bmp) => {
          decodingSetRef.current.delete(idx);
          const cache = bitmapCacheRef.current;

          // Keep bounded cache size so iOS/Android never hits memory ceiling
          const maxCache = isMobile ? 44 : 110;
          if (cache.size >= maxCache) {
            // Evict frame furthest from current scroll head
            const head = Math.round(currentProgressRef.current * (seq.frameCount - 1));
            let furthestKey = -1;
            let maxDist = -1;
            for (const key of cache.keys()) {
              const dist = Math.abs(key - head);
              if (dist > maxDist) {
                maxDist = dist;
                furthestKey = key;
              }
            }
            if (furthestKey !== -1 && furthestKey !== idx) {
              const evicted = cache.get(furthestKey);
              cache.delete(furthestKey);
              evicted?.close();
            }
          }

          cache.set(idx, bmp);

          // If this decoded frame is the one we currently want, draw immediately
          const desired = Math.round(currentProgressRef.current * (seq.frameCount - 1));
          if (isPriority && Math.abs(idx - desired) <= 1) {
            drawBitmapCover(bmp);
            lastDrawnFrameRef.current = idx;
          }
        })
        .catch(() => {
          decodingSetRef.current.delete(idx);
        });
    },
    [drawBitmapCover, isMobile]
  );

  // Prefetch a sliding window around active frame
  const prefetchWindow = useCallback(
    (centerIdx: number) => {
      const seq = sequenceRef.current;
      if (!seq) return;
      const radius = isMobile ? 16 : 30;
      decodeFrame(centerIdx, true);
      for (let offset = 1; offset <= radius; offset++) {
        if (centerIdx + offset < seq.frameCount) decodeFrame(centerIdx + offset);
        if (centerIdx - offset >= 0) decodeFrame(centerIdx - offset);
      }
    },
    [decodeFrame, isMobile]
  );

  // Load frame-0 poster immediately at 0ms & stream packed binary frame bundle
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    // Clear previous sequence caches on viewport breakpoint switch
    bitmapCacheRef.current.forEach((bmp) => bmp.close());
    bitmapCacheRef.current.clear();
    decodingSetRef.current.clear();
    sequenceRef.current = null;
    lastDrawnFrameRef.current = -1;
    setSequenceReady(false);
    setFallbackMode(false);
    setLoadPercent(0);

    // 1. Instant 0ms Poster decode to canvas
    fetch(posterUrl, { signal: controller.signal })
      .then((r) => r.blob())
      .then((blob) => createImageBitmap(blob))
      .then((bmp) => {
        if (!active) {
          bmp.close();
          return;
        }
        posterBitmapRef.current?.close();
        posterBitmapRef.current = bmp;
        if (lastDrawnFrameRef.current === -1) {
          drawBitmapCover(bmp);
        }
      })
      .catch(() => {
        // Poster fallback handled via <img>
      });

    // 2. Single-request fetch of binary packed WebP sequence
    (async () => {
      try {
        if (typeof createImageBitmap !== 'function') {
          throw new Error('createImageBitmap unavailable');
        }

        const res = await fetch(bundleUrl, { signal: controller.signal });
        if (!res.ok) throw new Error('Bundle fetch failed');

        const totalBytes = Number(res.headers.get('content-length') || 0);
        let buffer: ArrayBuffer;

        if (res.body) {
          const reader = res.body.getReader();
          const chunks: Uint8Array[] = [];
          let received = 0;

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value && value.byteLength > 0) {
              chunks.push(value);
              received += value.byteLength;
              if (active && totalBytes > 0) {
                setLoadPercent(Math.min(99, Math.round((received / totalBytes) * 100)));
              }
            }
          }

          const combined = new Uint8Array(received);
          let writeOffset = 0;
          for (const chunk of chunks) {
            combined.set(chunk, writeOffset);
            writeOffset += chunk.byteLength;
          }
          buffer = combined.buffer;
        } else {
          buffer = await res.arrayBuffer();
        }

        if (!active) return;

        // Parse IDXF header: [magic 4B][version 4B][frameCount 4B][lengths 4B * frameCount]
        const view = new DataView(buffer);
        const magic =
          String.fromCharCode(view.getUint8(0)) +
          String.fromCharCode(view.getUint8(1)) +
          String.fromCharCode(view.getUint8(2)) +
          String.fromCharCode(view.getUint8(3));

        if (magic !== 'IDXF') {
          throw new Error('Invalid frame bundle');
        }

        const frameCount = view.getUint32(8, true);
        const blobs: Blob[] = new Array(frameCount);
        let offset = 12 + frameCount * 4;

        for (let i = 0; i < frameCount; i++) {
          const len = view.getUint32(12 + i * 4, true);
          blobs[i] = new Blob([buffer.slice(offset, offset + len)], { type: 'image/webp' });
          offset += len;
        }

        // Pre-decode initial frame & neighborhood so first reveal and scroll are instantaneous
        const firstBmp = await createImageBitmap(blobs[0]);
        if (!active) {
          firstBmp.close();
          return;
        }

        sequenceRef.current = {
          blobs,
          frameCount,
          width: firstBmp.width,
          height: firstBmp.height,
        };
        bitmapCacheRef.current.set(0, firstBmp);

        const initialFrameIdx = Math.round(currentProgressRef.current * (frameCount - 1));
        if (initialFrameIdx === 0) {
          drawBitmapCover(firstBmp);
          lastDrawnFrameRef.current = 0;
        }
        setLoadPercent(100);
        setSequenceReady(true);
        prefetchWindow(initialFrameIdx);
      } catch (err: unknown) {
        if (!active || (err instanceof DOMException && err.name === 'AbortError')) return;
        setFallbackMode(true);
      }
    })();

    return () => {
      active = false;
      controller.abort();
    };
  }, [bundleUrl, posterUrl, drawBitmapCover, prefetchWindow]);

  // Cleanup GPU ImageBitmaps on unmount
  useEffect(() => {
    return () => {
      bitmapCacheRef.current.forEach((bmp) => bmp.close());
      bitmapCacheRef.current.clear();
      posterBitmapRef.current?.close();
    };
  }, []);

  // Locked 60fps/120fps Canvas Scrub Loop
  const renderLoop = useCallback(() => {
    const target = targetProgressRef.current;
    const diff = target - currentProgressRef.current;

    if (Math.abs(diff) > 0.0005) {
      currentProgressRef.current += prefersReducedMotion ? diff : diff * 0.16;
    } else {
      currentProgressRef.current = target;
    }

    const p = currentProgressRef.current;
    const seq = sequenceRef.current;

    if (seq) {
      const targetIdx = Math.max(
        0,
        Math.min(seq.frameCount - 1, Math.round(p * (seq.frameCount - 1)))
      );

      if (targetIdx !== lastDrawnFrameRef.current) {
        const cached = bitmapCacheRef.current.get(targetIdx);
        if (cached) {
          drawBitmapCover(cached);
          lastDrawnFrameRef.current = targetIdx;
          prefetchWindow(targetIdx);
        } else {
          // Draw nearest decoded neighbor immediately while priority-decoding target frame
          let nearestBmp: ImageBitmap | undefined;
          let nearestDist = Infinity;
          for (const [k, bmp] of bitmapCacheRef.current.entries()) {
            const d = Math.abs(k - targetIdx);
            if (d < nearestDist) {
              nearestDist = d;
              nearestBmp = bmp;
            }
          }
          if (nearestBmp) {
            drawBitmapCover(nearestBmp);
          }
          prefetchWindow(targetIdx);
        }
      }
    }

    // Update GPU scroll progress bar & percentage readout directly (0 React re-renders)
    if (progressBarRef.current) {
      progressBarRef.current.style.transform = `scaleX(${p})`;
    }
    if (progressTextRef.current) {
      progressTextRef.current.textContent = `${Math.round(p * 100)}%`;
    }

    rafIdRef.current = requestAnimationFrame(renderLoop);
  }, [drawBitmapCover, prefetchWindow, prefersReducedMotion]);

  useEffect(() => {
    rafIdRef.current = requestAnimationFrame(renderLoop);
    return () => {
      if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
    };
  }, [renderLoop]);

  // Passive Scroll & Resize Listener
  useEffect(() => {
    const handleScroll = () => {
      const scrollY = window.scrollY;
      const shouldSolid = scrollY > 40;
      setNavScrolled((prev) => (prev === shouldSolid ? prev : shouldSolid));

      const container = scrollContainerRef.current;
      if (!container) return;

      const rect = container.getBoundingClientRect();
      const maxScroll = container.offsetHeight - window.innerHeight;
      if (maxScroll <= 0) return;

      const progress = Math.min(1, Math.max(0, -rect.top / maxScroll));
      targetProgressRef.current = progress;

      // Unified 4-beat scroll story across mobile & desktop (bottom-docked on mobile to keep center open):
      // Beat 0: 0–21% | Beat 1: 21–48% | Beat 2: 48–77% | Beat 3: 77–100%
      const nextBeat: 0 | 1 | 2 | 3 =
        progress <= 0.21
          ? 0
          : progress <= 0.48
          ? 1
          : progress <= 0.77
          ? 2
          : 3;
      setActiveBeat((prev) => (prev === nextBeat ? prev : nextBeat));
    };

    const handleResize = () => {
      handleScroll();
      const seq = sequenceRef.current;
      if (seq) {
        const idx = Math.max(0, lastDrawnFrameRef.current);
        const bmp = bitmapCacheRef.current.get(idx) || posterBitmapRef.current;
        if (bmp) drawBitmapCover(bmp);
      } else if (posterBitmapRef.current) {
        drawBitmapCover(posterBitmapRef.current);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleResize, { passive: true });
    handleScroll();

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleResize);
    };
  }, [drawBitmapCover]);

  return (
    <div className="w-full bg-[#000000] text-[#F4F4F5] font-sans selection:bg-white/20 selection:text-white overflow-x-clip">
      {/* FULLSCREEN LOADING OVERLAY UNTIL FRAMES SYNC */}
      {!loaderDismissed && (
        <div
          aria-busy={!isContentReady}
          aria-label="Loading Indexa Capital"
          className={`fixed inset-0 z-[90] bg-[#000000] flex flex-col items-center justify-center px-6 pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] transition-opacity duration-500 ease-out select-none ${
            isContentReady ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          <div className="w-full max-w-xs flex flex-col items-center text-center">
            <div className="relative w-16 h-16 flex items-center justify-center mb-6">
              <div className="absolute inset-0 rounded-full border-2 border-[#1A1A1F]" />
              <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-white border-r-white/40 animate-spin" />
              <img
                src="/logo.jpeg"
                alt="Indexa Capital"
                className="w-9 h-9 rounded-xl object-cover border border-[#242429]"
              />
            </div>

            <p className="text-sm font-semibold tracking-tight text-white">
              Indexa Capital
            </p>
            <p className="text-xs text-[#8E8E93] mt-1 tabular-nums">
              {loadPercent >= 100
                ? 'Ready'
                : loadPercent > 0
                ? `Loading · ${loadPercent}%`
                : 'Loading...'}
            </p>

            <div className="w-48 h-1 bg-[#18181D] rounded-full overflow-hidden mt-4">
              {loadPercent > 0 ? (
                <div
                  className="h-full w-full bg-white origin-left transition-transform duration-150 ease-out"
                  style={{ transform: `scaleX(${loadPercent / 100})` }}
                />
              ) : (
                <div className="h-full w-1/3 bg-white/80 rounded-full animate-pulse mx-auto" />
              )}
            </div>
          </div>
        </div>
      )}

      {/* FIXED MINIMALIST NAVIGATION BAR */}
      <header
        className={`fixed top-0 left-0 right-0 z-50 pt-[env(safe-area-inset-top,0px)] transition-all duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          entered ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-3'
        } ${
          navScrolled
            ? 'bg-black/88 backdrop-blur-md border-b border-[#1E1E22]'
            : 'bg-gradient-to-b from-black/75 to-transparent'
        }`}
      >
        <div
          className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 ${
            navScrolled ? 'py-3' : 'py-3.5 sm:py-4'
          }`}
        >
          {/* Left: Logo */}
          <div
            onClick={() => window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' })}
            className="flex items-center gap-2.5 sm:gap-3 cursor-pointer group select-none"
          >
            <img
              src="/logo.jpeg"
              alt="Indexa Capital"
              className="h-8 w-auto rounded-lg object-contain border border-[#2E2E34] transition group-hover:border-white/40"
            />
            <div>
              <span className="font-bold text-sm tracking-tight text-white block leading-none">
                INDEXA CAPITAL
              </span>
              <span className="text-[9px] uppercase tracking-wider text-[#71717A] block font-medium mt-0.5">
                Digital Wealth Custody
              </span>
            </div>
          </div>

          {/* Right Controls: Clean Login / Dashboard + Top Nav Hamburger (No Get Started button) */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (firebaseUser) {
                  onEnterApp();
                } else if (onOpenAuth) {
                  onOpenAuth('login');
                } else {
                  onNavigatePage('auth');
                }
              }}
              className="text-xs text-[#D4D4D8] hover:text-white px-3 py-2 rounded-xl transition font-medium cursor-pointer"
            >
              {firebaseUser ? 'Dashboard' : 'Login'}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle Menu"
              className="p-2 rounded-xl bg-black/70 hover:bg-[#141418] border border-[#242428] text-white transition cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Clean Top Nav Hamburger Menu (Available on Mobile & Desktop) */}
        {mobileMenuOpen && (
          <div className="mt-2 mx-4 sm:mx-auto sm:max-w-7xl sm:px-6 lg:px-8 flex justify-end">
            <div className="w-full sm:w-72 rounded-2xl bg-[#09090B]/95 backdrop-blur-xl border border-[#242428] p-2.5 space-y-1 shadow-2xl">
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onOpenPlans();
                }}
                className="w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-medium text-[#D4D4D8] hover:text-white hover:bg-[#141418] transition block cursor-pointer"
              >
                Investment Plans
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigatePage('roadmap');
                }}
                className="w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-medium text-[#D4D4D8] hover:text-white hover:bg-[#141418] transition block cursor-pointer"
              >
                Execution Roadmap
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigatePage('about');
                }}
                className="w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-medium text-[#D4D4D8] hover:text-white hover:bg-[#141418] transition block cursor-pointer"
              >
                About Indexa Capital
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigatePage('referral-partner');
                }}
                className="w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-medium text-[#D4D4D8] hover:text-white hover:bg-[#141418] transition block cursor-pointer"
              >
                Referral Partner
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigatePage('privacy');
                }}
                className="w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-medium text-[#D4D4D8] hover:text-white hover:bg-[#141418] transition block cursor-pointer"
              >
                Privacy & Policy
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigatePage('terms');
                }}
                className="w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-medium text-[#D4D4D8] hover:text-white hover:bg-[#141418] transition block cursor-pointer"
              >
                Terms of Service
              </button>
              <div className="pt-1 border-t border-[#1C1C22]">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    if (firebaseUser) {
                      onEnterApp();
                    } else if (onOpenAuth) {
                      onOpenAuth('login');
                    } else {
                      onNavigatePage('auth');
                    }
                  }}
                  className="w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-semibold text-[#4ADE80] hover:bg-[#141418] transition block cursor-pointer"
                >
                  {firebaseUser ? 'Investor Dashboard' : 'Investor Login'}
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* PURE SCROLL-DRIVEN VIDEO FRAME ANIMATION EXPERIENCE (450vh) */}
      <section
        ref={scrollContainerRef}
        className="relative w-full h-[450vh] bg-black"
        id="hero-video-experience"
      >
        <div className="sticky top-0 h-[100dvh] w-full overflow-hidden bg-black">
          {/* Frame Stage with Smooth Entrance Scale + Fade */}
          <div
            className={`absolute inset-0 w-full h-full bg-black transition-all duration-[900ms] ease-[cubic-bezier(0.16,1,0.3,1)] ${
              entered ? 'opacity-100 scale-100' : 'opacity-0 scale-[1.03]'
            }`}
          >
            {/* 0ms Poster fallback underneath canvas */}
            <img
              src={posterUrl}
              alt="Indexa Capital Showcase"
              className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
            />

            {/* Primary GPU Canvas (60-120fps WebP ImageBitmap Frame Sequence) */}
            {!fallbackMode ? (
              <canvas
                ref={canvasRef}
                className="absolute inset-0 w-full h-full block pointer-events-none select-none"
              />
            ) : (
              <video
                src={fallbackVideoUrl}
                playsInline
                muted
                autoPlay
                loop
                className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
              />
            )}

            {/* Subtle edge scrims so character & phone center stage stay crystal sharp while bottom write-ups remain crisp */}
            <div className="hidden md:block absolute inset-y-0 left-0 w-2/5 pointer-events-none bg-gradient-to-r from-black/80 via-black/35 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 h-64 sm:h-60 pointer-events-none bg-gradient-to-t from-black/95 via-black/65 to-transparent" />
            <div className="absolute inset-x-0 top-0 h-24 pointer-events-none bg-gradient-to-b from-black/60 to-transparent" />
          </div>

          {/* BEAT 0 — INTRO CAPTION (0–21%)
              Mobile: Compact bottom-anchored write-up leaving upper ~72% clear!
              Desktop: Left-edge editorial hero leaving center character & phone clear! */}
          <div
            className={`absolute inset-x-0 bottom-12 md:bottom-auto md:top-1/2 md:-translate-y-1/2 max-w-7xl mx-auto px-4 sm:px-8 z-20 pointer-events-none transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              activeBeat === 0 ? 'opacity-100 translate-y-0 visible' : 'opacity-0 translate-y-4 invisible'
            }`}
          >
            <div className="max-w-sm md:max-w-md pointer-events-auto">
              <div
                className={`flex items-center gap-2 text-[10px] sm:text-[11px] font-semibold mb-1.5 sm:mb-3 transition-all duration-700 delay-100 ${
                  entered ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#4ADE80] animate-pulse" />
                <span className="text-[#4ADE80] uppercase tracking-widest">01 / 5% Daily ROI</span>
                <span className="text-[#52525B]">•</span>
                <span className="text-[#A1A1AA]">Institutional Custody</span>
              </div>

              <h1
                className={`text-2xl sm:text-5xl font-extrabold text-white tracking-tight leading-[1.08] mb-2 sm:mb-3 transition-all duration-700 delay-200 ${
                  entered ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
                }`}
              >
                Invest Smarter.
                <br />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-white via-[#EAEAEA] to-[#8E8E93]">
                  Build Your Future.
                </span>
              </h1>

              <p
                className={`text-xs sm:text-sm text-[#B4B4BC] leading-relaxed mb-3.5 sm:mb-5 transition-all duration-700 delay-300 ${
                  entered ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
                }`}
              >
                Automated 5% daily yield cycles with verified USDT TRC20, Base USDC, and multi-chain treasury settlement.
              </p>

              <div
                className={`flex items-center gap-2.5 transition-all duration-700 delay-[380ms] ${
                  entered ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onOpenPlans()}
                  className="bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] font-bold px-4 sm:px-5 py-2.5 rounded-xl text-xs transition shadow-xl active:scale-95 cursor-pointer flex items-center gap-1.5"
                >
                  <span>Explore Plans</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (firebaseUser) {
                      onEnterApp();
                    } else if (onOpenAuth) {
                      onOpenAuth('register');
                    } else {
                      onEnterApp();
                    }
                  }}
                  className="bg-black/75 hover:bg-[#18181C] text-white border border-[#2E2E34] font-semibold px-4 py-2.5 rounded-xl text-xs transition active:scale-95 cursor-pointer"
                >
                  Get Started
                </button>
              </div>
            </div>
          </div>

          {/* BEAT 1 — VERIFIED CUSTODY & LEDGER WRITE-UP (21–48%, Mobile & Desktop) */}
          <div
            className={`absolute inset-x-0 bottom-12 md:bottom-auto md:top-1/2 md:-translate-y-1/2 max-w-7xl mx-auto px-4 sm:px-8 z-20 pointer-events-none transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              activeBeat === 1 ? 'opacity-100 translate-y-0 visible' : 'opacity-0 translate-y-4 invisible'
            }`}
          >
            <div className="max-w-sm md:max-w-md pointer-events-auto">
              <span className="text-[10px] sm:text-[11px] uppercase tracking-widest text-[#4ADE80] font-bold block mb-1.5">
                02 / Zero-Trust Treasury
              </span>
              <h2 className="text-xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight mb-2">
                Verified On-Chain.
                <br />
                <span className="text-[#9E9EA8]">Double-Entry Security.</span>
              </h2>
              <p className="text-xs sm:text-sm text-[#B4B4BC] leading-relaxed mb-3">
                Every inbound deposit requires cryptographic TXID verification and admin node confirmation before crediting your vault, protected by custom inactivity PIN lock.
              </p>
              <button
                type="button"
                onClick={() => onNavigatePage('about')}
                className="text-xs font-semibold text-white hover:text-[#4ADE80] transition inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>Read Custody Architecture</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* BEAT 2 — SIMPLIFIED CUSTODY & SYNDICATE NETWORK (48–77%, Mobile & Desktop) */}
          <div
            className={`absolute inset-x-0 bottom-12 md:bottom-auto md:top-1/2 md:-translate-y-1/2 max-w-7xl mx-auto px-4 sm:px-8 z-20 pointer-events-none transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              activeBeat === 2 ? 'opacity-100 translate-y-0 visible' : 'opacity-0 translate-y-4 invisible'
            }`}
          >
            <div className="max-w-sm md:max-w-md pointer-events-auto">
              <span className="text-[10px] sm:text-[11px] uppercase tracking-widest text-[#4ADE80] font-bold block mb-1.5">
                03 / Syndicate &amp; Plans
              </span>
              <h2 className="text-xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight mb-2">
                Everything You Need.
                <br />
                <span className="text-[#9E9EA8]">10% / 3% / 2% Partner Tiers.</span>
              </h2>
              <p className="text-xs sm:text-sm text-[#B4B4BC] leading-relaxed mb-3">
                Track active 10 to 40-day contracts live on your dashboard while earning instant 3-tier commissions across your invited investor network.
              </p>
              <button
                type="button"
                onClick={() => onNavigatePage('roadmap')}
                className="text-xs font-semibold text-white hover:text-[#4ADE80] transition inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>View Execution Roadmap</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* BEAT 3 — FINAL POSE CTA (77–100%)
              Tucked cleanly at bottom on mobile & left on desktop */}
          <div
            className={`absolute inset-x-0 bottom-12 md:bottom-auto md:top-1/2 md:-translate-y-1/2 max-w-7xl mx-auto px-4 sm:px-8 z-20 pointer-events-none transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              activeBeat === 3 ? 'opacity-100 translate-y-0 visible' : 'opacity-0 translate-y-4 invisible'
            }`}
          >
            <div className="max-w-sm md:max-w-md pointer-events-auto">
              <span className="text-[10px] sm:text-xs uppercase tracking-widest text-[#4ADE80] font-bold block mb-1.5">
                04 / Take Control
              </span>
              <h2 className="text-2xl sm:text-5xl font-extrabold text-white tracking-tight leading-tight mb-2">
                Your Capital.
                <br />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-white via-[#EAEAEA] to-[#8E8E93]">
                  Autonomous Yield.
                </span>
              </h2>
              <p className="text-xs sm:text-sm text-[#B4B4BC] leading-relaxed mb-3">
                Enter your persistent investor vault from mobile or desktop with zero-surcharge external withdrawals.
              </p>
              <div className="flex flex-wrap items-center gap-2.5 mt-2">
                <button
                  type="button"
                  onClick={() => onEnterApp()}
                  className="bg-[#EAEAEA] hover:bg-white text-[#0A0A0B] font-bold px-5 py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm transition shadow-2xl shadow-white/15 active:scale-95 cursor-pointer flex items-center gap-1.5"
                >
                  <span>Explore Indexa Capital</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigatePage('roadmap')}
                  className="bg-black/75 hover:bg-[#18181C] text-white border border-[#2E2E34] font-semibold px-4 py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm transition active:scale-95 cursor-pointer"
                >
                  View Plans &amp; Roadmap
                </button>
              </div>
            </div>
          </div>

          {/* Minimal Bottom Dock: Whisper-thin Sequence Scrub Line Only (Links live in Top Nav Hamburger) */}
          <div className="absolute bottom-[calc(0.75rem+env(safe-area-inset-bottom,0px))] inset-x-0 px-4 z-30 pointer-events-none">
            <div className="max-w-md mx-auto">
              <div className="flex items-center justify-between text-[9px] text-[#71717A] mb-1 font-mono tracking-wider">
                <span>
                  {sequenceReady || fallbackMode
                    ? 'SCROLL TO EXPLORE'
                    : `LOADING · ${loadPercent}%`}
                </span>
                <span ref={progressTextRef}>0%</span>
              </div>
              <div className="w-full h-[3px] bg-[#1C1C22] rounded-full overflow-hidden">
                <div
                  ref={progressBarRef}
                  className="h-full w-full bg-white origin-left"
                  style={{ transform: 'scaleX(0)', willChange: 'transform' }}
                />
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
