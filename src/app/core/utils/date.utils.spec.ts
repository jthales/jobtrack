import {
  addDays,
  diffInDays,
  formatDate,
  formatRelative,
  isISODate,
  maxDate,
  parseISODate,
  startOfWeek,
  toISODate,
  toLocalISODate,
  todayISO,
} from './date.utils';

describe('date.utils', () => {
  it('formats local dates as YYYY-MM-DD', () => {
    expect(toISODate(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(todayISO(new Date(2026, 11, 1, 23, 59))).toBe('2026-12-01');
  });

  it('adds days across month, leap-year and year boundaries', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-12-01', 0)).toBe('2026-12-01');
    expect(addDays('2026-12-01', 14)).toBe('2026-12-15');
  });

  it('computes whole-day differences in both directions', () => {
    expect(diffInDays('2026-01-01', '2026-01-31')).toBe(30);
    expect(diffInDays('2026-01-31', '2026-01-01')).toBe(-30);
    expect(diffInDays('2026-03-01', '2026-04-01')).toBe(31);
    expect(diffInDays('2026-12-01', '2026-12-01')).toBe(0);
    expect(diffInDays('invalid', '2026-12-01')).toBe(0);
  });

  it('validates ISO dates strictly', () => {
    expect(isISODate('2026-02-28')).toBe(true);
    expect(isISODate('2024-02-29')).toBe(true);
    expect(isISODate('2026-02-30')).toBe(false);
    expect(isISODate('2026-13-01')).toBe(false);
    expect(isISODate('2026-2-1')).toBe(false);
    expect(isISODate('2026-12-01T10:00:00Z')).toBe(false);
    expect(isISODate(20261201)).toBe(false);
    expect(isISODate(null)).toBe(false);
  });

  it('parses dates and timestamps', () => {
    const date = parseISODate('2026-12-01');
    expect(date?.getFullYear()).toBe(2026);
    expect(date?.getMonth()).toBe(11);
    expect(date?.getDate()).toBe(1);
    expect(parseISODate('2026-12-01T12:00:00.000Z')).toBeInstanceOf(Date);
    expect(parseISODate('not a date')).toBeNull();
    expect(parseISODate(null)).toBeNull();
    expect(parseISODate('')).toBeNull();
    expect(toLocalISODate('2026-12-01T12:00:00.000Z')).toBe('2026-12-01');
    expect(toLocalISODate(undefined)).toBeNull();
  });

  it('returns the latest date ignoring empty values', () => {
    expect(maxDate('2026-01-01', null, '2026-03-01', undefined, '2026-02-01')).toBe('2026-03-01');
    expect(maxDate('2026-01-01', '2026-05-10T12:00:00.000Z')).toBe('2026-05-10');
    expect(maxDate(null, undefined, 'garbage')).toBeNull();
  });

  it('returns the Monday of the week', () => {
    // 2026-12-01 is a Tuesday.
    expect(startOfWeek('2026-12-01')).toBe('2026-11-30');
    expect(startOfWeek('2026-11-30')).toBe('2026-11-30');
    expect(startOfWeek('2026-12-06')).toBe('2026-11-30');
    expect(startOfWeek('2026-12-07')).toBe('2026-12-07');
    expect(parseISODate(startOfWeek('2027-01-01'))?.getDay()).toBe(1);
  });

  it('formats dates in pt-BR', () => {
    expect(formatDate('2026-12-01')).toBe('01/12/2026');
    expect(formatDate('2026-12-01', 'short')).toBe('01/12');
    expect(formatDate(null)).toBe('—');
    expect(formatDate('nope')).toBe('—');
  });

  it('describes relative dates in Portuguese', () => {
    const today = '2026-12-01';
    expect(formatRelative('2026-12-01', today)).toBe('hoje');
    expect(formatRelative('2026-12-02', today)).toBe('amanhã');
    expect(formatRelative('2026-11-30', today)).toBe('ontem');
    expect(formatRelative('2026-12-04', today)).toBe('em 3 dias');
    expect(formatRelative('2026-11-28', today)).toBe('há 3 dias');
    expect(formatRelative(null, today)).toBe('—');
    expect(formatRelative('garbage', today)).toBe('—');
  });
});
