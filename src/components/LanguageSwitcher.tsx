import React, { useState, useRef, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Globe, ChevronDown, Check, Search, Loader2, X } from 'lucide-react';
import { useTranslation } from '../context/TranslationContext.tsx';

interface LanguageSwitcherProps {
  variant?: 'compact' | 'labeled' | 'full';
  align?: 'left' | 'right' | 'center';
  direction?: 'down' | 'up';
  compactOnMobile?: boolean;
  className?: string;
  onSelectComplete?: () => void;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  variant = 'compact',
  align = 'right',
  direction = 'down',
  compactOnMobile = false,
  className = '',
  onSelectComplete,
}) => {
  const { currentLanguage, languages, isTranslating, translateError, setLanguage } = useTranslation();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (
        rootRef.current &&
        !rootRef.current.contains(target) &&
        (!sheetRef.current || !sheetRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  // Prevent background page scroll while the mobile language sheet is open
  useEffect(() => {
    if (!open || !isMobileViewport || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open, isMobileViewport]);

  const filteredLanguages = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return languages;
    return languages.filter(
      (lang) =>
        lang.name.toLowerCase().includes(q) ||
        lang.nativeName.toLowerCase().includes(q) ||
        lang.code.toLowerCase().includes(q) ||
        lang.shortCode.toLowerCase().includes(q) ||
        (lang.aliases && lang.aliases.some((alias) => alias.toLowerCase().includes(q)))
    );
  }, [languages, search]);

  const handleSelect = (code: string) => {
    setLanguage(code);
    setOpen(false);
    setSearch('');
    onSelectComplete?.();
  };

  const labeledText =
    currentLanguage.code === 'en' ? 'Select Language' : currentLanguage.nativeName;

  const listContent = (mobileMode: boolean) => (
    <>
      <div className={`${mobileMode ? 'p-4' : 'p-2.5'} border-b border-[#1E1E24] bg-[#0E0E11] shrink-0`}>
        {mobileMode && (
          <div className="w-10 h-1 rounded-full bg-[#2E2E38] mx-auto mb-3" />
        )}
        <div className="flex items-center justify-between mb-2.5 px-0.5">
          <div>
            <span className={`${mobileMode ? 'text-xs' : 'text-[11px]'} font-bold uppercase tracking-wider text-white block`}>
              Select Language
            </span>
            {mobileMode && (
              <span className="text-[11px] text-[#8E8E93]">
                {languages.length} supported languages
              </span>
            )}
          </div>
          {mobileMode ? (
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close language selector"
              className="w-9 h-9 rounded-xl bg-[#18181D] border border-[#272730] flex items-center justify-center text-[#A1A1AA] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <span className="text-[10px] font-mono text-[#4ADE80]">
              {languages.length} languages
            </span>
          )}
        </div>
        <div className="relative">
          <Search className="w-4 h-4 text-[#71717A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search any language..."
            className={`w-full bg-[#18181D] border border-[#272730] focus:border-[#4ADE80]/60 rounded-xl pl-9 ${
              search ? 'pr-8' : 'pr-3'
            } ${mobileMode ? 'py-2.5' : 'py-1.5'} text-white placeholder-[#71717A] focus:outline-none`}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear language search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        {translateError && (
          <p className="mt-2 px-1 text-xs text-amber-400 leading-snug">
            {translateError}
          </p>
        )}
      </div>

      <div
        className={`${
          mobileMode ? 'flex-1 overflow-y-auto p-3 space-y-1.5 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]' : 'max-h-72 overflow-y-auto p-1.5 space-y-0.5'
        }`}
      >
        {filteredLanguages.length === 0 ? (
          <div className="py-6 text-center text-xs text-[#71717A]">
            No matching language
          </div>
        ) : (
          filteredLanguages.map((lang) => {
            const isActive = lang.code === currentLanguage.code;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => handleSelect(lang.code)}
                className={`w-full flex items-center justify-between gap-3 ${
                  mobileMode ? 'px-3.5 py-3 min-h-[48px]' : 'px-2.5 py-2'
                } rounded-xl text-left transition cursor-pointer ${
                  isActive
                    ? 'bg-[#18261E] text-white border border-[#234A31]'
                    : 'text-[#D4D4D8] hover:text-white hover:bg-[#1A1A20] border border-transparent'
                }`}
              >
                <div className="min-w-0">
                  <span className={`${mobileMode ? 'text-sm' : 'text-xs'} font-semibold block truncate`}>
                    {lang.nativeName}
                  </span>
                  <span className={`${mobileMode ? 'text-xs' : 'text-[10px]'} text-[#8E8E93] block truncate`}>
                    {lang.name}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono text-[11px] text-[#71717A] bg-[#18181D] px-1.5 py-0.5 rounded">
                    {lang.shortCode}
                  </span>
                  {isActive && <Check className="w-4 h-4 text-[#4ADE80]" />}
                </div>
              </button>
            );
          })
        )}
      </div>
    </>
  );

  return (
    <div
      ref={rootRef}
      translate="no"
      className={`relative notranslate ${variant === 'full' ? 'w-full' : 'inline-block'} ${className}`}
    >
      {variant === 'compact' ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label="Select Language"
          title={`Language: ${currentLanguage.name}`}
          className="inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5 sm:py-2 rounded-xl bg-[#121216] hover:bg-[#1B1B22] border border-[#24242C] hover:border-[#363642] text-xs font-medium text-[#E4E4E7] hover:text-white transition cursor-pointer shrink-0 active:scale-95"
        >
          {isTranslating ? (
            <Loader2 className="w-3.5 h-3.5 text-[#4ADE80] animate-spin shrink-0" />
          ) : (
            <Globe className="w-3.5 h-3.5 text-[#4ADE80] shrink-0" />
          )}
          <span className="font-mono text-[11px] font-semibold tracking-wide">
            {currentLanguage.shortCode}
          </span>
          <ChevronDown
            className={`w-3 h-3 text-[#8E8E93] transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </button>
      ) : variant === 'labeled' ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label="Select Language"
          title={`Language: ${currentLanguage.name}`}
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl bg-[#121216] hover:bg-[#1B1B22] border border-[#262630] hover:border-[#3A3A46] text-xs font-medium text-[#E4E4E7] hover:text-white transition cursor-pointer shrink-0 active:scale-95 whitespace-nowrap"
        >
          {isTranslating ? (
            <Loader2 className="w-3.5 h-3.5 text-[#4ADE80] animate-spin shrink-0" />
          ) : (
            <Globe className="w-3.5 h-3.5 text-[#4ADE80] shrink-0" />
          )}
          <span className={compactOnMobile ? 'hidden sm:inline' : 'inline'}>
            {labeledText}
          </span>
          <span className="font-mono text-[10px] font-semibold text-[#8E8E93] bg-[#1A1A22] px-1.5 py-0.5 rounded-md">
            {currentLanguage.shortCode}
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-[#8E8E93] transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#141416] hover:bg-[#1B1B20] border border-[#242428] text-xs font-medium text-white transition cursor-pointer"
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            {isTranslating ? (
              <Loader2 className="w-4 h-4 text-[#4ADE80] animate-spin shrink-0" />
            ) : (
              <Globe className="w-4 h-4 text-[#4ADE80] shrink-0" />
            )}
            <span className="truncate">
              {currentLanguage.code === 'en' ? 'Select Language · English' : currentLanguage.nativeName}
              <span className="text-[#8E8E93] ml-1.5">({currentLanguage.shortCode})</span>
            </span>
          </span>
          <ChevronDown
            className={`w-4 h-4 text-[#8E8E93] shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          />
        </button>
      )}

      {open && !isMobileViewport && (
        <div
          className={`absolute z-[90] w-72 rounded-2xl bg-[#121215] border border-[#27272F] shadow-2xl shadow-black/80 overflow-hidden flex flex-col ${
            direction === 'up' ? 'bottom-full mb-2' : 'mt-2'
          } ${
            align === 'left'
              ? 'left-0'
              : align === 'center'
                ? 'left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:right-0'
                : 'right-0'
          }`}
        >
          {listContent(false)}
        </div>
      )}

      {open &&
        isMobileViewport &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            translate="no"
            className="notranslate fixed inset-0 z-[150] flex items-end justify-center bg-black/75 backdrop-blur-sm"
            onClick={(e) => {
              if (e.target === e.currentTarget) setOpen(false);
            }}
          >
            <div
              ref={sheetRef}
              role="dialog"
              aria-modal="true"
              aria-label="Select Language"
              className="w-full max-w-lg max-h-[82dvh] rounded-t-3xl bg-[#121215] border-t border-x border-[#27272F] shadow-2xl flex flex-col overflow-hidden"
            >
              {listContent(true)}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
