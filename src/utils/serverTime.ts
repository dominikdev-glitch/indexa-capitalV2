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

export interface MadridClockSnapshot {
  time: string;
  shortTime: string;
  date: string;
  zoneAbbr: 'CET' | 'CEST';
}

export function getMadridClockSnapshot(nowMs: number = Date.now()): MadridClockSnapshot {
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
    setSnapshot(getMadridClockSnapshot());
    const id = window.setInterval(() => {
      setSnapshot(getMadridClockSnapshot());
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);

  return snapshot;
}
