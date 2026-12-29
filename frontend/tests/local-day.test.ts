import { describe, expect, it } from 'vitest';
import { localDay } from '../src/ui/local-day.ts';

describe('localDay', () => {
  it('gives the day of the local clock, with two digits', () => {
    expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(localDay(new Date(2026, 11, 28, 0, 0))).toBe('2026-12-28');
  });
});
