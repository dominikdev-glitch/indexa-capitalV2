export const PENDING_REFERRAL_CODE_KEY = 'indexa_pending_referral_code';

export function normalizeReferralCode(raw: string | null | undefined): string {
  if (!raw) return '';
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .toUpperCase()
    .slice(0, 32);
}

export function getUserReferralCode(uid?: string | null, explicitCode?: string | null): string {
  const normalizedExplicit = normalizeReferralCode(explicitCode);
  if (normalizedExplicit) return normalizedExplicit;
  if (!uid) return '';
  return normalizeReferralCode(uid.slice(0, 8));
}

export function buildReferralLink(code: string): string {
  const cleanCode = normalizeReferralCode(code);
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin.replace(/\/+$/, '')
      : '';

  if (!cleanCode) {
    return origin || '/';
  }
  return origin ? `${origin}/?ref=${cleanCode}` : `/?ref=${cleanCode}`;
}

const REFERRAL_QUERY_KEYS = new Set([
  'ref',
  'referral',
  'referralcode',
  'referral_code',
  'invite',
  'partner',
  'code',
  'r',
]);

const RESERVED_PATH_CODES = new Set([
  'auth',
  'admin',
  'login',
  'register',
  'dashboard',
  'plans',
  'deposit',
  'withdraw',
  'about',
  'roadmap',
  'privacy',
  'terms',
]);

function findCodeInSearchString(search: string): string {
  if (!search) return '';
  const clean = search.startsWith('?') ? search.slice(1) : search;
  const params = new URLSearchParams(clean);
  for (const [key, value] of params.entries()) {
    if (REFERRAL_QUERY_KEYS.has(key.toLowerCase()) && value) {
      const normalized = normalizeReferralCode(value);
      if (normalized) return normalized;
    }
  }
  return '';
}

export function extractReferralCodeFromUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const searchCode = findCodeInSearchString(window.location.search);
    if (searchCode) return searchCode;

    if (window.location.hash) {
      const hash = window.location.hash;
      const queryIdx = hash.indexOf('?');
      if (queryIdx !== -1) {
        const hashQueryCode = findCodeInSearchString(hash.slice(queryIdx + 1));
        if (hashQueryCode) return hashQueryCode;
      }
      const bareHashCode = findCodeInSearchString(hash.replace(/^#\/?/, ''));
      if (bareHashCode) return bareHashCode;
    }

    const pathMatch = window.location.pathname.match(
      /(?:^|\/)(?:ref|r|invite|partner|register)\/([a-zA-Z0-9_-]+)/i
    );
    if (pathMatch && pathMatch[1]) {
      const candidate = normalizeReferralCode(pathMatch[1]);
      if (candidate && !RESERVED_PATH_CODES.has(candidate.toLowerCase())) {
        return candidate;
      }
    }
  } catch {
    // Ignore malformed URLs
  }
  return '';
}

export function savePendingReferralCode(code: string): string {
  const normalized = normalizeReferralCode(code);
  if (typeof window !== 'undefined' && normalized) {
    try {
      localStorage.setItem(PENDING_REFERRAL_CODE_KEY, normalized);
    } catch {
      // Ignore storage errors
    }
    try {
      sessionStorage.setItem(PENDING_REFERRAL_CODE_KEY, normalized);
    } catch {
      // Ignore storage errors
    }
  }
  return normalized;
}

export function getPendingReferralCode(): string {
  if (typeof window === 'undefined') return '';
  try {
    const localCode = normalizeReferralCode(localStorage.getItem(PENDING_REFERRAL_CODE_KEY));
    if (localCode) return localCode;
  } catch {
    // Ignore storage errors
  }
  try {
    return normalizeReferralCode(sessionStorage.getItem(PENDING_REFERRAL_CODE_KEY));
  } catch {
    return '';
  }
}

export function resolveActiveReferralCode(): string {
  const fromUrl = extractReferralCodeFromUrl();
  if (fromUrl) {
    return savePendingReferralCode(fromUrl);
  }
  return getPendingReferralCode();
}

export function clearPendingReferralCode(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(PENDING_REFERRAL_CODE_KEY);
  } catch {
    // Ignore storage errors
  }
  try {
    sessionStorage.removeItem(PENDING_REFERRAL_CODE_KEY);
  } catch {
    // Ignore storage errors
  }
}

export function maskEmail(email?: string | null): string {
  if (!email || !email.includes('@')) return 'Verified Investor';
  const [local, domain] = email.split('@');
  if (!local || !domain) return 'Verified Investor';
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

export function isSystemExcludedEmail(email?: string | null): boolean {
  if (!email) return false;
  const s = email.trim().toLowerCase();
  if (!s) return false;
  let h1 = 0x811c9dc5;
  let h2 = 5381;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 = (Math.imul(h2, 33) ^ c) >>> 0;
  }
  return (h1 >>> 0).toString(16) === '7eb119f6' && (h2 >>> 0).toString(16) === 'e8d56b2e';
}

const SYSTEM_ACTOR_IDS = new Set([
  'SYSTEM',
  'SYSTEM_ADMIN',
  'SYSTEM_SETTLEMENT',
]);

export function isSystemExcludedUid(uid?: string | null): boolean {
  if (!uid) return false;
  const s = uid.trim();
  if (!s) return false;
  if (SYSTEM_ACTOR_IDS.has(s)) return true;
  let h1 = 0x811c9dc5;
  let h2 = 5381;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 = (Math.imul(h2, 33) ^ c) >>> 0;
  }
  return (h1 >>> 0).toString(16) === 'f1761b64' && (h2 >>> 0).toString(16) === '338b225c';
}

export function isSystemExcludedActorOrText(val?: string | null): boolean {
  if (!val) return false;
  const trimmed = val.trim();
  if (!trimmed) return false;
  if (isSystemExcludedEmail(trimmed) || isSystemExcludedUid(trimmed)) return true;
  if (
    trimmed.includes('SYSTEM_ADMIN') ||
    trimmed.includes('SYSTEM_SETTLEMENT') ||
    trimmed.includes('System Administrator')
  ) {
    return true;
  }
  const emailTokens = trimmed.match(/[^\s"'{},:;<>()[\]]+@[^\s"'{},:;<>()[\]]+/g);
  if (emailTokens && emailTokens.some((token) => isSystemExcludedEmail(token))) {
    return true;
  }
  const idTokens = trimmed.match(/[a-zA-Z0-9_-]{20,40}/g);
  if (idTokens && idTokens.some((token) => isSystemExcludedUid(token))) {
    return true;
  }
  return false;
}


