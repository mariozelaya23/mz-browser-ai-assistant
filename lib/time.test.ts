import { describe, expect, it } from 'vitest';
import { formatClockTime, formatDuration, formatHistoryDate } from './time';

// Local-time construction keeps the expectations stable in any timezone.
const now = new Date(2026, 11, 13, 15, 30);

describe('formatHistoryDate', () => {
  it('shows the time for today', () => {
    expect(formatHistoryDate(new Date(2026, 11, 13, 9, 5).toISOString(), now)).toBe('09:05');
  });

  it('labels the previous day', () => {
    expect(formatHistoryDate(new Date(2026, 11, 12, 22, 0).toISOString(), now)).toBe(
      'Yesterday',
    );
  });

  it('shows month and day within the same year', () => {
    expect(formatHistoryDate(new Date(2026, 10, 3, 12, 0).toISOString(), now)).toBe('Nov 3');
  });

  it('includes the year for older entries', () => {
    expect(formatHistoryDate(new Date(2025, 0, 8, 12, 0).toISOString(), now)).toBe(
      'Jan 8, 2025',
    );
  });

  it('returns an empty string for invalid input', () => {
    expect(formatHistoryDate('not a date', now)).toBe('');
  });
});

describe('formatClockTime', () => {
  it('formats local hours and minutes with two digits', () => {
    expect(formatClockTime(new Date(2026, 11, 13, 8, 5).toISOString())).toBe('08:05');
    expect(formatClockTime(new Date(2026, 11, 13, 23, 59).toISOString())).toBe('23:59');
    expect(formatClockTime('bad')).toBe('');
  });
});

describe('formatDuration', () => {
  it('formats sub-second, second, minute, and hour durations', () => {
    expect(formatDuration(420)).toBe('<1s');
    expect(formatDuration(1000)).toBe('1s');
    expect(formatDuration(12500)).toBe('13s');
    expect(formatDuration(65000)).toBe('1m 5s');
    expect(formatDuration(3720000)).toBe('1h 2m');
    expect(formatDuration(Number.NaN)).toBe('<1s');
  });
});
