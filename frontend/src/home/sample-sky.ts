import type { ApplicationStatus } from '../api/types.ts';
import type { SkyStar } from '../sky/sky-layout.ts';

const DAY = 24 * 60 * 60 * 1000;

const star = (
  id: string,
  company: string,
  position: string,
  score: number | null,
  events: [ApplicationStatus, number][],
) => ({ id, company, position, score, events });

// Invented companies. The first four are the ones in the demo account.
const samples = [
  star('orbita', 'Orbita Pagos', 'Backend Developer', 88, [
    ['saved', 21],
    ['applied', 20],
    ['technical_test', 14],
    ['interview', 6],
  ]),
  star('nimbo', 'Nimbo Cloud', 'Platform Engineer', 34, [
    ['saved', 18],
    ['applied', 17],
    ['rejected', 9],
  ]),
  star('andina', 'Tienda Andina', 'Full Stack Developer', 61, [
    ['saved', 8],
    ['applied', 7],
  ]),
  star('faro', 'Faro Labs', 'Junior Backend Developer', null, [['saved', 1]]),
  star('cauce', 'Cauce Energía', 'API Developer', 93, [
    ['saved', 27],
    ['applied', 26],
    ['interview', 15],
    ['offer', 3],
  ]),
];

export const sampleSky = (now: number): SkyStar[] =>
  samples.map(({ events, ...rest }) => ({
    ...rest,
    events: events.map(([status, daysAgo]) => ({ status, at: now - daysAgo * DAY, note: null })),
  }));
