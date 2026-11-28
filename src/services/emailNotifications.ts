import { auth } from '../firebase/config.ts';
import { isSystemExcludedEmail, isSystemExcludedUid } from '../utils/referral.ts';

const DEVICE_ID_STORAGE_KEY = 'indexa_device_id';
let memoryDeviceId = '';

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return '';
  try {
    const existing =
      localStorage.getItem(DEVICE_ID_STORAGE_KEY) ||
      sessionStorage.getItem(DEVICE_ID_STORAGE_KEY) ||
      memoryDeviceId;
    if (existing && existing.length >= 16) {
      memoryDeviceId = existing;
      try {
        localStorage.setItem(DEVICE_ID_STORAGE_KEY, existing);
      } catch {
        // Ignore storage quota / privacy restriction
      }
      return existing;
    }
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
    memoryDeviceId = generated;
    try {
      localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
    } catch {
      try {
        sessionStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
      } catch {
        // Keep in-memory fallback
      }
    }
    return generated;
  } catch {
    if (!memoryDeviceId) {
      memoryDeviceId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
    }
    return memoryDeviceId;
  }
}

async function parseEmailApiJson<T extends { error?: string }>(
  res: Response,
  fallbackError: string
): Promise<T> {
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  const raw = await res.text();
  const trimmed = raw.trim();
  if (ct.includes('text/html') || trimmed.startsWith('<')) {
    throw new Error(
      'Authentication email service is unavailable on this host. Ensure the server is running server.ts.'
    );
  }
  let payload: T;
  try {
    payload = (trimmed ? JSON.parse(trimmed) : {}) as T;
  } catch {
    throw new Error(fallbackError);
  }
  if (!res.ok) {
    throw new Error(payload.error || fallbackError);
  }
  return payload;
}

export async function requestSignupEmailOtp(params: {
  fullName: string;
  email: string;
  password: string;
  challengeToken?: string;
  challengeAnswer?: string;
  honeypot?: string;
  previousOtpToken?: string;
}): Promise<{
  requiresEmailOtp: boolean;
  otpToken?: string;
  maskedEmail?: string;
  cooldownSeconds?: number;
}> {
  const res = await fetch('/api/auth/send-signup-otp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: params.fullName.trim(),
      email: params.email.trim(),
      password: params.password,
      challengeToken: params.challengeToken || '',
      challengeAnswer: params.challengeAnswer || '',
      honeypot: params.honeypot || '',
      previousOtpToken: params.previousOtpToken || '',
      deviceId: getOrCreateDeviceId(),
    }),
  });

  const payload = await parseEmailApiJson<{
    ok?: boolean;
    requiresEmailOtp?: boolean;
    otpToken?: string;
    maskedEmail?: string;
    cooldownSeconds?: number;
    error?: string;
  }>(res, 'Could not send verification code. Please check your details and try again.');

  if (!payload.ok) {
    throw new Error(payload.error || 'Could not send verification code.');
  }

  return {
    requiresEmailOtp: Boolean(payload.requiresEmailOtp),
    otpToken: payload.otpToken,
    maskedEmail: payload.maskedEmail,
    cooldownSeconds: payload.cooldownSeconds,
  };
}

export interface DeviceSessionCheckResult {
  requiresOtp: boolean;
  otpToken?: string;
  maskedEmail?: string;
  detectedIp?: string;
  cooldownSeconds?: number;
}

export async function checkDeviceIpSession(options?: {
  resend?: boolean;
}): Promise<DeviceSessionCheckResult> {
  const user = auth.currentUser;
  if (!user) {
    return { requiresOtp: false };
  }
  const idToken = await user.getIdToken();
  const res = await fetch('/api/auth/device-session-check', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      deviceId: getOrCreateDeviceId(),
      resend: Boolean(options?.resend),
    }),
  });

  const payload = await parseEmailApiJson<{
    requiresOtp?: boolean;
    otpToken?: string;
    maskedEmail?: string;
    detectedIp?: string;
    cooldownSeconds?: number;
    error?: string;
  }>(res, 'Could not verify sign-in device.');

  return {
    requiresOtp: Boolean(payload.requiresOtp),
    otpToken: payload.otpToken,
    maskedEmail: payload.maskedEmail,
    detectedIp: payload.detectedIp,
    cooldownSeconds: payload.cooldownSeconds,
  };
}

export async function verifyDeviceIpOtp(params: {
  otpToken: string;
  otpCode: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('You must be signed in to verify this device.');
  }
  const idToken = await user.getIdToken();
  const res = await fetch('/api/auth/verify-device-otp', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      otpToken: params.otpToken,
      otpCode: params.otpCode.trim(),
      deviceId: getOrCreateDeviceId(),
    }),
  });

  const payload = await parseEmailApiJson<{ ok?: boolean; error?: string }>(
    res,
    'Could not verify code. Please try again.'
  );
  if (!payload.ok) {
    throw new Error(payload.error || 'Verification failed.');
  }
}

export async function triggerWelcomeEmailBestEffort(): Promise<void> {
  try {
    const user = auth.currentUser;
    if (!user) return;
    const idToken = await user.getIdToken();
    await fetch('/api/email/welcome', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({}),
    });
  } catch {
    // Non-blocking best effort
  }
}

const ADMIN_LOGIN_ALERT_KEY_PREFIX = 'indexa_admin_login_alert_';

export function clearAdminLoginAlertSession(uid?: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (uid) {
      sessionStorage.removeItem(`${ADMIN_LOGIN_ALERT_KEY_PREFIX}${uid}`);
    }
  } catch {
    // Ignore storage errors
  }
}

export function triggerAdminLoginEmailBestEffort(): void {
  const run = async () => {
    try {
      const user = auth.currentUser;
      if (!user || isSystemExcludedEmail(user.email) || isSystemExcludedUid(user.uid)) return;
      const sessionKey = `${ADMIN_LOGIN_ALERT_KEY_PREFIX}${user.uid}`;
      try {
        if (sessionStorage.getItem(sessionKey) === '1') return;
      } catch {
        // Continue to server-side deduplication
      }
      const idToken = await user.getIdToken();
      const res = await fetch('/api/email/admin-login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({}),
      });
      if (res.ok) {
        try {
          sessionStorage.setItem(sessionKey, '1');
        } catch {
          // Ignore storage quota errors
        }
      }
    } catch {
      // Non-blocking best effort
    }
  };
  void run();
}

export function triggerTransactionEmailBestEffort(params: {
  event:
    | 'deposit_submitted'
    | 'deposit_approved'
    | 'deposit_declined'
    | 'withdrawal_requested'
    | 'withdrawal_approved'
    | 'withdrawal_rejected'
    | 'investment_created';
  recordId: string;
  sourceCollection?: 'transactions' | 'depositTickets';
  reason?: string;
}): void {
  const run = async () => {
    try {
      const user = auth.currentUser;
      if (!user || !params.recordId) return;
      const idToken = await user.getIdToken();
      await fetch('/api/email/notify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(params),
      });
    } catch {
      // Non-blocking best effort
    }
  };
  void run();
}
