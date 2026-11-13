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

export function extractReferralCodeFromUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const params = new URLSearchParams(window.location.search);
    const queryRef = params.get('ref') || params.get('invite') || params.get('partner');
    if (queryRef) {
      return normalizeReferralCode(queryRef);
    }

    const pathMatch = window.location.pathname.match(/^\/ref\/([a-zA-Z0-9_-]+)/i);
    if (pathMatch && pathMatch[1]) {
      return normalizeReferralCode(pathMatch[1]);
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
  }
  return normalized;
}

export function getPendingReferralCode(): string {
  if (typeof window === 'undefined') return '';
  try {
    return normalizeReferralCode(localStorage.getItem(PENDING_REFERRAL_CODE_KEY));
  } catch {
    return '';
  }
}

export function clearPendingReferralCode(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(PENDING_REFERRAL_CODE_KEY);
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
