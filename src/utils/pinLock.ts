import { UserPinConfig } from '../types/index.ts';

const PIN_STORAGE_PREFIX = 'indexa_pin_cfg_v1_';
const LAST_ACTIVE_PREFIX = 'indexa_last_active_v1_';
const SESSION_LOCKED_PREFIX = 'indexa_pin_locked_v1_';

export const DEFAULT_AUTO_LOCK_MINUTES = 15;

export function isValidPinFormat(pin: string): boolean {
  return /^\d{4,6}$/.test(pin);
}

export function generatePinSalt(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashPin(pin: string, salt: string): Promise<string> {
  const input = `${salt}:indexa-vault:${pin}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const encoded = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Fallback deterministic mixing if SubtleCrypto unavailable
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  return `${(h1 >>> 0).toString(16)}${(h2 >>> 0).toString(16)}`;
}

export async function verifyPinAgainstConfig(pin: string, config: UserPinConfig | null): Promise<boolean> {
  if (!config || !config.enabled || !config.hash || !config.salt) return false;
  const computed = await hashPin(pin, config.salt);
  return computed === config.hash;
}

export function saveLocalPinConfig(uid: string, config: UserPinConfig | null): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    const key = `${PIN_STORAGE_PREFIX}${uid}`;
    if (!config || !config.enabled) {
      localStorage.removeItem(key);
    } else {
      localStorage.setItem(key, JSON.stringify(config));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function getLocalPinConfig(uid: string): UserPinConfig | null {
  if (typeof window === 'undefined' || !uid) return null;
  try {
    const raw = localStorage.getItem(`${PIN_STORAGE_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserPinConfig;
    if (parsed && parsed.enabled && parsed.hash && parsed.salt) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function resolveEffectivePinConfig(uid: string, remoteConfig?: UserPinConfig | null): UserPinConfig | null {
  const local = getLocalPinConfig(uid);
  if (remoteConfig && remoteConfig.enabled && remoteConfig.hash && remoteConfig.salt) {
    if (!local || new Date(remoteConfig.updatedAt).getTime() >= new Date(local.updatedAt).getTime()) {
      saveLocalPinConfig(uid, remoteConfig);
      return remoteConfig;
    }
  }
  return local;
}

export function recordUserActivity(uid: string, timestamp: number = Date.now()): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    localStorage.setItem(`${LAST_ACTIVE_PREFIX}${uid}`, String(timestamp));
  } catch {
    // Ignore storage errors
  }
}

export function getLastActivityTimestamp(uid: string): number {
  if (typeof window === 'undefined' || !uid) return Date.now();
  try {
    const raw = localStorage.getItem(`${LAST_ACTIVE_PREFIX}${uid}`);
    const parsed = raw ? Number(raw) : NaN;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : Date.now();
  } catch {
    return Date.now();
  }
}

export function setDeviceLockFlag(uid: string, locked: boolean): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    const key = `${SESSION_LOCKED_PREFIX}${uid}`;
    if (locked) {
      localStorage.setItem(key, '1');
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore
  }
}

export function isDeviceLockedFlagged(uid: string): boolean {
  if (typeof window === 'undefined' || !uid) return false;
  try {
    return localStorage.getItem(`${SESSION_LOCKED_PREFIX}${uid}`) === '1';
  } catch {
    return false;
  }
}

export function shouldLockForInactivity(uid: string, config: UserPinConfig | null): boolean {
  if (!uid || !config || !config.enabled) return false;
  if (isDeviceLockedFlagged(uid)) return true;
  const timeoutMinutes = config.autoLockMinutes > 0 ? config.autoLockMinutes : DEFAULT_AUTO_LOCK_MINUTES;
  const timeoutMs = timeoutMinutes * 60 * 1000;
  const lastActive = getLastActivityTimestamp(uid);
  return Date.now() - lastActive >= timeoutMs;
}
