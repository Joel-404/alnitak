import type { ApplicationStatus } from '../api/types.ts';

export type SkyStar = {
  id: string;
  company: string;
  position: string;
  score: number | null;
  // Oldest first, at least one
  events: { status: ApplicationStatus; at: number; note: string | null }[];
};

export type SkyPoint = {
  x: number;
  y: number;
  status: ApplicationStatus;
  at: number;
  note: string | null;
};

export type PlacedStar = SkyStar & {
  points: SkyPoint[];
  head: SkyPoint;
  radius: number;
  label: { x: number; y: number; anchor: 'start' | 'end' };
};

export type SkyLayout = {
  width: number;
  height: number;
  stars: PlacedStar[];
  // One curve per stage, from the horizon up
  bands: { status: ApplicationStatus; path: string; label: { x: number; y: number } }[];
  ticks: { x: number; y: number; at: number }[];
};

const DAY = 24 * 60 * 60 * 1000;
const LEVELS: ApplicationStatus[] = ['saved', 'applied', 'technical_test', 'interview', 'offer'];
const LABEL_HEIGHT = 17;
const MAX_LABEL_LENGTH = 26;

export const starLabel = (company: string) =>
  company.length > MAX_LABEL_LENGTH ? `${company.slice(0, MAX_LABEL_LENGTH - 1)}…` : company;

// Without an analysis the size says nothing, so it stays in the middle.
export const starRadius = (score: number | null) =>
  score === null ? 7 : 4.5 + (Math.min(Math.max(score, 0), 100) / 100) * 7.5;

const tickStep = (span: number) => {
  const days = span / DAY;
  return ([1, 2, 7, 14, 30, 60, 90, 180].find((step) => days / step <= 7) ?? 365) * DAY;
};

type Options = { width: number; height: number; now: number };

// Pure geometry, with no React: it can be tested with plain numbers.
export const layoutSky = (stars: SkyStar[], { width, height, now }: Options): SkyLayout => {
  const narrow = width < 600;
  const left = narrow ? 16 : 128;
  const right = width - (narrow ? 24 : 120);
  const top = 34;
  const horizon = height - 84;
  const below = height - 46;

  const oldest = Math.min(now - 7 * DAY, ...stars.map((star) => star.events[0].at));
  const span = now - oldest;
  const toX = (at: number) => left + ((Math.min(at, now) - oldest) / span) * (right - left);

  // The lines bend like the dome of the sky: lower at the edges than in the middle.
  const bend = narrow ? 12 : 30;
  const curve = (x: number) => bend * ((2 * x) / width - 1) ** 2;
  const levelY = (status: ApplicationStatus) => {
    const level = LEVELS.indexOf(status);
    return level < 0
      ? below
      : horizon - bend - (level * (horizon - bend - top)) / (LEVELS.length - 1);
  };
  const toY = (status: ApplicationStatus, x: number) =>
    LEVELS.includes(status) ? levelY(status) + curve(x) : levelY(status);

  const placed = stars.map((star) => {
    const points = star.events.map(({ status, at, note }) => {
      const x = toX(at);
      return { x, y: toY(status, x), status, at, note };
    });
    return { ...star, points, head: points[points.length - 1], radius: starRadius(star.score) };
  });

  // Two applications with the same stage on the same day would hide each other.
  for (const [index, star] of placed.entries()) {
    const taken = placed.slice(0, index);
    const collides = () =>
      taken.some(({ head }) => Math.hypot(head.x - star.head.x, head.y - star.head.y) < 16);
    for (let tries = 0; collides() && tries < 12; tries += 1) {
      star.head.x -= 9;
      star.head.y += tries % 2 ? 7 : -7;
    }
  }

  // Labels sit beside the star and move down until they stop covering another one.
  const labels: { from: number; to: number; y: number }[] = [];
  const withLabels = placed.map((star) => {
    const textWidth = starLabel(star.company).length * 8;
    const start = star.head.x + star.radius + 8;
    const fits = start + textWidth < width - 4;
    const x = fits ? start : star.head.x - star.radius - 8;
    const box = fits ? [x, x + textWidth] : [x - textWidth, x];

    let y = star.head.y + 5;
    while (
      labels.some((l) => l.from < box[1] && l.to > box[0] && Math.abs(l.y - y) < LABEL_HEIGHT)
    ) {
      y += LABEL_HEIGHT;
    }
    labels.push({ from: box[0], to: box[1], y });

    return { ...star, label: { x, y, anchor: fits ? ('start' as const) : ('end' as const) } };
  });

  const step = tickStep(span);
  const ticks = [];
  for (let at = now; at >= oldest; at -= step) {
    ticks.push({ at, x: toX(at), y: height - 12 });
  }

  return {
    width,
    height,
    stars: withLabels,
    bands: LEVELS.map((status) => {
      const edge = levelY(status) + curve(0);
      // A quadratic curve with this control point is exactly the parabola of curve().
      const control = 2 * levelY(status) - edge;
      return {
        status,
        path: `M0 ${edge} Q${width / 2} ${control} ${width} ${edge}`,
        // Measured where the text ends, the highest point of the line under it.
        label: { x: narrow ? 8 : 12, y: toY(status, 110) - 9 },
      };
    }),
    ticks: ticks.reverse(),
  };
};
