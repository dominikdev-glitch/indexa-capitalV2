import { useEffect, useState } from 'react';

export const SERVER_TIMEZONE = 'Europe/Madrid';

function parseDate(input: string | number | Date): Date | null {
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }
  const d = new Date(input);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function getMadridZoneAbbr(input: string | number | Date = Date.now()): 'CET' | 'CEST' {
  const date = parseDate(input) ?? new Date();
  try {
    const offsetStr = new Intl.DateTimeFormat('en-GB', {
      timeZone: SERVER_TIMEZONE,
      timeZoneName: 'longOffset',
    }).format(date);
    return offsetStr.includes('+02:00') ? 'CEST' : 'CET';
  } catch {
    return 'CET';
  }
}

export function formatMadridTime(
  input: string | number | Date = Date.now(),
  options: Intl.DateTimeFormatOptions = {}
): string {
  const date = parseDate(input);
  if (!date) return '—';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: SERVER_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    ...options,
  }).format(date);
}

export function formatMadridDate(
  input: string | number | Date = Date.now(),
  options: Intl.DateTimeFormatOptions = {}
): string {
  const date = parseDate(input);
  if (!date) return '—';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: SERVER_TIMEZONE,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    ...options,
  }).format(date);
}

export function formatMadridDateTime(
  input: string | number | Date = Date.now(),
  options: Intl.DateTimeFormatOptions & { includeZone?: boolean } = {}
): string {
  const date = parseDate(input);
  if (!date) return '—';
  const { includeZone = false, ...intlOptions } = options;
  const formatted = new Intl.DateTimeFormat('en-US', {
    timeZone: SERVER_TIMEZONE,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    ...intlOptions,
  }).format(date);
  return includeZone ? `${formatted} ${getMadridZoneAbbr(date)}` : formatted;
}

let serverClockOffsetMs = 0;
let lastServerSyncMs = 0;
let pendingSyncPromise: Promise<number> | null = null;

export function getServerNowMs(): number {
  return Date.now() + serverClockOffsetMs;
}

export async function syncServerClockOffset(force = false): Promise<number> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') {
    return serverClockOffsetMs;
  }
  const now = Date.now();
  if (!force && lastServerSyncMs > 0 && now - lastServerSyncMs < 5 * 60 * 1000) {
    return serverClockOffsetMs;
  }
  if (pendingSyncPromise) {
    return pendingSyncPromise;
  }

  pendingSyncPromise = (async () => {
    try {
      const reqStart = Date.now();
      const apiRes = await fetch(`${window.location.origin}/api/server-time?_clk=${reqStart}`, {
        method: 'GET',
        cache: 'no-store',
      });
      if (apiRes.ok) {
        const data = (await apiRes.json()) as { nowMs?: number };
        if (typeof data.nowMs === 'number' && Number.isFinite(data.nowMs)) {
          const reqEnd = Date.now();
          const midpoint = reqStart + Math.floor((reqEnd - reqStart) / 2);
          serverClockOffsetMs = data.nowMs - midpoint;
          lastServerSyncMs = reqEnd;
          return serverClockOffsetMs;
        }
      }

      const fallbackStart = Date.now();
      const res = await fetch(`${window.location.origin}/?_clk=${fallbackStart}`, {
        method: 'HEAD',
        cache: 'no-store',
      });
      const dateHeader = res.headers.get('date');
      if (dateHeader) {
        const parsedServerMs = Date.parse(dateHeader);
        if (!Number.isNaN(parsedServerMs)) {
          const reqEnd = Date.now();
          const midpoint = fallbackStart + Math.floor((reqEnd - fallbackStart) / 2);
          serverClockOffsetMs = parsedServerMs - midpoint;
          lastServerSyncMs = reqEnd;
        }
      }
    } catch {
      // Offline or local dev without server time — retain last known offset
    } finally {
      pendingSyncPromise = null;
    }
    return serverClockOffsetMs;
  })();

  return pendingSyncPromise;
}

export interface MadridClockSnapshot {
  time: string;
  shortTime: string;
  date: string;
  zoneAbbr: 'CET' | 'CEST';
}

export function getMadridClockSnapshot(nowMs: number = getServerNowMs()): MadridClockSnapshot {
  const dateObj = new Date(nowMs);
  return {
    time: formatMadridTime(dateObj, { second: '2-digit', hour12: false }),
    shortTime: formatMadridTime(dateObj, { hour12: false }),
    date: formatMadridDate(dateObj),
    zoneAbbr: getMadridZoneAbbr(dateObj),
  };
}

export function useMadridServerClock(intervalMs = 1000): MadridClockSnapshot {
  const [snapshot, setSnapshot] = useState<MadridClockSnapshot>(() => getMadridClockSnapshot());

  useEffect(() => {
    syncServerClockOffset().then(() => {
      setSnapshot(getMadridClockSnapshot());
    }).catch(() => {});
    setSnapshot(getMadridClockSnapshot());
    const id = window.setInterval(() => {
      setSnapshot(getMadridClockSnapshot());
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);

  return snapshot;
}
