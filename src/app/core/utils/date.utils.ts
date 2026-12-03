import { ISODate } from '../models';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 86_400_000;

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** Formats a Date as `YYYY-MM-DD` using the local timezone. */
export function toISODate(date: Date): ISODate {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayISO(now: Date = new Date()): ISODate {
  return toISODate(now);
}

export function isISODate(value: unknown): value is ISODate {
  if (typeof value !== 'string' || !ISO_DATE_RE.test(value)) return false;
  const date = parseISODate(value);
  return date !== null && toISODate(date) === value;
}

/** Parses `YYYY-MM-DD` as a local date at midnight. Accepts full ISO timestamps too. */
export function parseISODate(value: string | null | undefined): Date | null {
  if (!value) return null;
  if (ISO_DATE_RE.test(value)) {
    const [y, m, d] = value.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    // Reject impossible dates such as 2026-02-30 (Date would roll them over).
    if (
      Number.isNaN(date.getTime()) ||
      date.getFullYear() !== y ||
      date.getMonth() !== m - 1 ||
      date.getDate() !== d
    ) {
      return null;
    }
    return date;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Converts any ISO date/timestamp to a local calendar date. */
export function toLocalISODate(value: string | null | undefined): ISODate | null {
  const date = parseISODate(value);
  return date ? toISODate(date) : null;
}

export function addDays(date: ISODate, days: number): ISODate {
  const parsed = parseISODate(date) ?? new Date();
  parsed.setDate(parsed.getDate() + days);
  return toISODate(parsed);
}

/** Whole calendar days from `from` to `to` (positive when `to` is later). */
export function diffInDays(from: ISODate, to: ISODate): number {
  const a = parseISODate(from);
  const b = parseISODate(to);
  if (!a || !b) return 0;
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / MS_PER_DAY);
}

/** Returns the latest of the given dates (ignores null/invalid values). */
export function maxDate(...values: (string | null | undefined)[]): ISODate | null {
  let best: ISODate | null = null;
  for (const value of values) {
    const local = toLocalISODate(value);
    if (local && (best === null || local > best)) best = local;
  }
  return best;
}

/** Monday of the week that contains `date`. */
export function startOfWeek(date: ISODate): ISODate {
  const parsed = parseISODate(date) ?? new Date();
  const weekday = (parsed.getDay() + 6) % 7;
  parsed.setDate(parsed.getDate() - weekday);
  return toISODate(parsed);
}

const shortFormatter = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' });
const longFormatter = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

export function formatDate(
  value: string | null | undefined,
  style: 'short' | 'long' = 'long',
): string {
  const date = parseISODate(value);
  if (!date) return '—';
  return (style === 'short' ? shortFormatter : longFormatter).format(date);
}

/** Human friendly relative description in Portuguese ("hoje", "em 3 dias", "há 2 dias"). */
export function formatRelative(value: ISODate | null | undefined, today: ISODate): string {
  if (!value) return '—';
  const local = toLocalISODate(value);
  if (!local) return '—';
  const days = diffInDays(today, local);
  if (days === 0) return 'hoje';
  if (days === 1) return 'amanhã';
  if (days === -1) return 'ontem';
  return days > 0 ? `em ${days} dias` : `há ${Math.abs(days)} dias`;
}
