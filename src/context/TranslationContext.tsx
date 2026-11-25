import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';

export interface LanguageOption {
  code: string;
  shortCode: string;
  name: string;
  nativeName: string;
  rtl?: boolean;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'en', shortCode: 'EN', name: 'English', nativeName: 'English' },
  { code: 'es', shortCode: 'ES', name: 'Spanish', nativeName: 'Español' },
  { code: 'fr', shortCode: 'FR', name: 'French', nativeName: 'Français' },
  { code: 'de', shortCode: 'DE', name: 'German', nativeName: 'Deutsch' },
  { code: 'pt', shortCode: 'PT', name: 'Portuguese', nativeName: 'Português' },
  { code: 'ar', shortCode: 'AR', name: 'Arabic', nativeName: 'العربية', rtl: true },
  { code: 'zh-CN', shortCode: 'ZH', name: 'Chinese (Simplified)', nativeName: '简体中文' },
  { code: 'ja', shortCode: 'JA', name: 'Japanese', nativeName: '日本語' },
  { code: 'ko', shortCode: 'KO', name: 'Korean', nativeName: '한국어' },
  { code: 'ru', shortCode: 'RU', name: 'Russian', nativeName: 'Русский' },
  { code: 'it', shortCode: 'IT', name: 'Italian', nativeName: 'Italiano' },
  { code: 'tr', shortCode: 'TR', name: 'Turkish', nativeName: 'Türkçe' },
  { code: 'nl', shortCode: 'NL', name: 'Dutch', nativeName: 'Nederlands' },
  { code: 'hi', shortCode: 'HI', name: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'id', shortCode: 'ID', name: 'Indonesian', nativeName: 'Bahasa Indonesia' },
  { code: 'vi', shortCode: 'VI', name: 'Vietnamese', nativeName: 'Tiếng Việt' },
  { code: 'pl', shortCode: 'PL', name: 'Polish', nativeName: 'Polski' },
  { code: 'uk', shortCode: 'UK', name: 'Ukrainian', nativeName: 'Українська' },
];

const STORAGE_KEY = 'indexa_site_lang';
const WIDGET_ELEMENT_ID = 'google_translate_element';

interface TranslationContextValue {
  language: string;
  currentLanguage: LanguageOption;
  languages: LanguageOption[];
  isTranslating: boolean;
  translateError: string | null;
  setLanguage: (code: string) => void;
}

const TranslationContext = createContext<TranslationContextValue | undefined>(undefined);

declare global {
  interface Window {
    __indexaGoogleTranslateInit?: () => void;
    __indexaDomGuardInstalled?: boolean;
    google?: {
      translate?: {
        TranslateElement?: {
          new (
            options: {
              pageLanguage: string;
              includedLanguages?: string;
              autoDisplay?: boolean;
            },
            elementId: string
          ): unknown;
          InlineLayout?: {
            SIMPLE: unknown;
          };
        };
      };
    };
  }
}

/**
 * Prevents React reconciliation NotFoundError when Google Translate wraps text nodes in <font> tags.
 */
function installReactTranslateDomGuard() {
  if (typeof window === 'undefined' || typeof Node === 'undefined' || window.__indexaDomGuardInstalled) {
    return;
  }
  window.__indexaDomGuardInstalled = true;

  const originalRemoveChild = Node.prototype.removeChild;
  const originalInsertBefore = Node.prototype.insertBefore;

  Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
    if (child && child.parentNode !== this) {
      let ancestor: Node | null = child.parentNode;
      while (ancestor && ancestor.parentNode !== this) {
        ancestor = ancestor.parentNode;
      }
      if (ancestor && ancestor.parentNode === this && ancestor.nodeName === 'FONT') {
        return originalRemoveChild.call(this, ancestor) as T;
      }
      return child;
    }
    return originalRemoveChild.call(this, child) as T;
  };

  Node.prototype.insertBefore = function <T extends Node>(
    this: Node,
    newNode: T,
    referenceNode: Node | null
  ): T {
    if (referenceNode && referenceNode.parentNode !== this) {
      let ancestor: Node | null = referenceNode.parentNode;
      while (ancestor && ancestor.parentNode !== this) {
        ancestor = ancestor.parentNode;
      }
      if (ancestor && ancestor.parentNode === this) {
        return originalInsertBefore.call(this, newNode, ancestor) as T;
      }
      return originalInsertBefore.call(this, newNode, null) as T;
    }
    return originalInsertBefore.call(this, newNode, referenceNode) as T;
  };
}

function setGoogTransCookie(targetCode: string) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const hostname = window.location.hostname;
  const parts = hostname.split('.');
  const domainVariants = [hostname];
  if (parts.length >= 2) {
    domainVariants.push(`.${parts.slice(-2).join('.')}`);
  }

  if (targetCode === 'en') {
    const expired = 'Thu, 01 Jan 1970 00:00:00 GMT';
    document.cookie = `googtrans=; expires=${expired}; path=/`;
    for (const d of domainVariants) {
      document.cookie = `googtrans=; expires=${expired}; path=/; domain=${d}`;
    }
    return;
  }

  const cookieVal = `/en/${targetCode}`;
  document.cookie = `googtrans=${cookieVal}; path=/; SameSite=Lax`;
  for (const d of domainVariants) {
    document.cookie = `googtrans=${cookieVal}; path=/; domain=${d}; SameSite=Lax`;
  }
}

function getInitialLanguage(): string {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && SUPPORTED_LANGUAGES.some((l) => l.code === saved)) {
      return saved;
    }
    const match = document.cookie.match(/(?:^|;\s*)googtrans=\/en\/([^;]+)/);
    if (match?.[1]) {
      const cookieLang = decodeURIComponent(match[1]);
      if (SUPPORTED_LANGUAGES.some((l) => l.code === cookieLang)) {
        return cookieLang;
      }
    }
  } catch {
    // Ignore storage access errors
  }
  return 'en';
}

export const TranslationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<string>(getInitialLanguage);
  const [isTranslating, setIsTranslating] = useState(false);
  const [translateError, setTranslateError] = useState<string | null>(null);
  const widgetInitPromiseRef = useRef<Promise<boolean> | null>(null);
  const activeTargetRef = useRef<string>(language);

  useEffect(() => {
    installReactTranslateDomGuard();
  }, []);

  const ensureGoogleTranslateReady = useCallback((): Promise<boolean> => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      return Promise.resolve(false);
    }

    const existingCombo = document.querySelector<HTMLSelectElement>('.goog-te-combo');
    if (existingCombo && existingCombo.options.length > 0) {
      return Promise.resolve(true);
    }

    if (widgetInitPromiseRef.current) {
      return widgetInitPromiseRef.current;
    }

    widgetInitPromiseRef.current = new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        if (!ok) {
          widgetInitPromiseRef.current = null;
        }
        resolve(ok);
      };

      const ensureContainer = () => {
        let el = document.getElementById(WIDGET_ELEMENT_ID);
        if (!el) {
          el = document.createElement('div');
          el.id = WIDGET_ELEMENT_ID;
          el.className = 'notranslate';
          el.setAttribute('aria-hidden', 'true');
          el.style.cssText =
            'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;';
          document.body.appendChild(el);
        }
        return el;
      };

      const waitForCombo = () => {
        const start = Date.now();
        const timer = window.setInterval(() => {
          const combo = document.querySelector<HTMLSelectElement>('.goog-te-combo');
          if (combo && combo.options.length > 0) {
            window.clearInterval(timer);
            finish(true);
          } else if (Date.now() - start > 7000) {
            window.clearInterval(timer);
            finish(false);
          }
        }, 120);
      };

      const initWidget = () => {
        try {
          const TranslateElementCtor = window.google?.translate?.TranslateElement;
          if (!TranslateElementCtor) {
            finish(false);
            return;
          }
          const container = ensureContainer();
          if (!container.hasChildNodes()) {
            new TranslateElementCtor(
              {
                pageLanguage: 'en',
                includedLanguages: SUPPORTED_LANGUAGES.map((l) => l.code).join(','),
                autoDisplay: false,
              },
              WIDGET_ELEMENT_ID
            );
          }
          waitForCombo();
        } catch {
          finish(false);
        }
      };

      ensureContainer();
      window.__indexaGoogleTranslateInit = initWidget;

      if (window.google?.translate?.TranslateElement) {
        initWidget();
        return;
      }

      const existingScript = document.getElementById('indexa-google-translate-script') as HTMLScriptElement | null;
      if (existingScript) {
        waitForCombo();
        return;
      }

      const script = document.createElement('script');
      script.id = 'indexa-google-translate-script';
      script.src = 'https://translate.google.com/translate_a/element.js?cb=__indexaGoogleTranslateInit';
      script.async = true;
      script.onerror = () => {
        finish(false);
      };
      document.head.appendChild(script);

      window.setTimeout(() => {
        const combo = document.querySelector<HTMLSelectElement>('.goog-te-combo');
        if (!combo || combo.options.length === 0) {
          finish(false);
        }
      }, 9000);
    });

    return widgetInitPromiseRef.current;
  }, []);

  const applyLanguage = useCallback(
    async (targetCode: string, isInitialBoot = false) => {
      activeTargetRef.current = targetCode;
      const option = SUPPORTED_LANGUAGES.find((l) => l.code === targetCode) || SUPPORTED_LANGUAGES[0];

      if (typeof document !== 'undefined') {
        document.documentElement.dir = option.rtl ? 'rtl' : 'ltr';
        document.documentElement.lang = option.code;
      }

      try {
        localStorage.setItem(STORAGE_KEY, targetCode);
      } catch {
        // Ignore storage errors
      }

      if (targetCode === 'en') {
        setGoogTransCookie('en');
        setTranslateError(null);
        setIsTranslating(false);

        if (!isInitialBoot) {
          const isDomTranslated =
            document.documentElement.classList.contains('translated-ltr') ||
            document.documentElement.classList.contains('translated-rtl') ||
            Boolean(document.querySelector('font[style], .goog-te-combo'));
          if (isDomTranslated) {
            window.location.reload();
          }
        }
        return;
      }

      setGoogTransCookie(targetCode);
      setIsTranslating(true);
      setTranslateError(null);

      const ready = await ensureGoogleTranslateReady();
      if (activeTargetRef.current !== targetCode) {
        return;
      }

      if (!ready) {
        setIsTranslating(false);
        setTranslateError('Translator service is blocked or offline on this network.');
        return;
      }

      const combo = document.querySelector<HTMLSelectElement>('.goog-te-combo');
      if (combo) {
        if (combo.value !== targetCode) {
          combo.value = targetCode;
          combo.dispatchEvent(new Event('change', { bubbles: true }));
        }
        window.setTimeout(() => {
          if (activeTargetRef.current === targetCode) {
            setIsTranslating(false);
          }
        }, 450);
      } else {
        setIsTranslating(false);
      }
    },
    [ensureGoogleTranslateReady]
  );

  // Sync saved non-English language automatically on first load
  useEffect(() => {
    if (language !== 'en') {
      void applyLanguage(language, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setLanguage = useCallback(
    (code: string) => {
      const normalized = SUPPORTED_LANGUAGES.some((l) => l.code === code) ? code : 'en';
      setLanguageState(normalized);
      void applyLanguage(normalized, false);
    },
    [applyLanguage]
  );

  const currentLanguage =
    SUPPORTED_LANGUAGES.find((l) => l.code === language) || SUPPORTED_LANGUAGES[0];

  return (
    <TranslationContext.Provider
      value={{
        language,
        currentLanguage,
        languages: SUPPORTED_LANGUAGES,
        isTranslating,
        translateError,
        setLanguage,
      }}
    >
      {children}
    </TranslationContext.Provider>
  );
};

export function useTranslation() {
  const ctx = useContext(TranslationContext);
  if (!ctx) {
    throw new Error('useTranslation must be used within a TranslationProvider');
  }
  return ctx;
}
