import { describe, expect, it } from 'vitest';
import type { ApplicationStatus } from '../src/api/types.ts';
import { layoutSky, starLabel, starRadius, type SkyStar } from '../src/sky/sky-layout.ts';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 27);
const options = { width: 1000, height: 440, now: NOW };

const star = (
  id: string,
  score: number | null,
  ...events: [ApplicationStatus, number][]
): SkyStar => ({
  id,
  company: `Company ${id}`,
  position: 'Developer',
  score,
  events: events.map(([status, daysAgo]) => ({ status, at: NOW - daysAgo * DAY, note: null })),
});

describe('layoutSky', () => {
  it('climbs with each stage and moves right with time', () => {
    const { stars } = layoutSky(
      [star('1', 80, ['saved', 20], ['applied', 15], ['interview', 5], ['offer', 1])],
      options,
    );
    const { points } = stars[0];

    for (let i = 1; i < points.length; i += 1) {
      expect(points[i].y).toBeLessThan(points[i - 1].y);
      expect(points[i].x).toBeGreaterThan(points[i - 1].x);
    }
  });

  it('puts closed applications below the horizon', () => {
    const { stars } = layoutSky(
      [star('1', null, ['saved', 9]), star('2', null, ['applied', 9], ['rejected', 3])],
      options,
    );

    expect(stars[1].head.y).toBeGreaterThan(stars[0].head.y);
  });

  it('draws a better match as a bigger star', () => {
    expect(starRadius(90)).toBeGreaterThan(starRadius(40));
    expect(starRadius(null)).toBeGreaterThan(starRadius(0));
    expect(starRadius(null)).toBeLessThan(starRadius(100));
  });

  it('separates stars and labels that would cover each other', () => {
    const { stars } = layoutSky(
      ['1', '2', '3'].map((id) => star(id, null, ['applied', 4])),
      options,
    );

    for (const [i, a] of stars.entries()) {
      for (const b of stars.slice(i + 1)) {
        expect(Math.hypot(a.head.x - b.head.x, a.head.y - b.head.y)).toBeGreaterThanOrEqual(16);
        expect(Math.abs(a.label.y - b.label.y)).toBeGreaterThanOrEqual(17);
      }
    }
  });

  it('stays inside the drawing at phone size, also for something saved right now', () => {
    const { stars } = layoutSky([star('1', 100, ['saved', 400]), star('2', 100, ['saved', 0])], {
      ...options,
      width: 320,
    });

    for (const { head, label } of stars) {
      expect(head.x).toBeGreaterThanOrEqual(0);
      expect(head.x).toBeLessThanOrEqual(320);
      expect(label.x).toBeGreaterThan(0);
      expect(Number.isFinite(head.y)).toBe(true);
    }
  });

  it('shortens a very long company name', () => {
    expect(starLabel('Orbita Pagos')).toBe('Orbita Pagos');
    expect(starLabel('x'.repeat(200))).toHaveLength(26);
  });

  it('works without any application', () => {
    const { stars, bands, ticks } = layoutSky([], options);

    expect(stars).toEqual([]);
    expect(bands).toHaveLength(5);
    expect(ticks.length).toBeGreaterThan(1);
  });
});
