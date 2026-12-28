import type { Application, ApplicationJourney, ApplicationStatus } from '../api/types.ts';
import type { SkyStar } from '../sky/sky-layout.ts';

type Journeys = Record<string, ApplicationJourney>;

const DAY = 24 * 60 * 60 * 1000;
const ANSWERS: ApplicationStatus[] = ['technical_test', 'interview', 'offer', 'rejected'];

export const toSkyStar = (application: Application, journey?: ApplicationJourney): SkyStar => ({
  id: application.id,
  company: application.company,
  position: application.position,
  score: journey?.latestScore ?? null,
  events: journey?.events.length
    ? journey.events.map(({ toStatus, changedAt, note }) => ({
        status: toStatus,
        at: Date.parse(changedAt),
        note,
      }))
    : [{ status: application.status, at: Date.parse(application.createdAt), note: null }],
});

export const daysAgo = (at: string | number, now: number) =>
  Math.max(0, Math.floor((now - new Date(at).getTime()) / DAY));

export const formatDays = (days: number) => (days === 1 ? '1 day' : `${days} days`);

export type SearchSummary = {
  sent: number;
  answered: number;
  // Median days between applying and the first answer. null when nobody has answered.
  daysToAnswer: number | null;
};

export const summarize = (applications: Application[], journeys: Journeys): SearchSummary => {
  const waits: number[] = [];
  let sent = 0;

  for (const { id } of applications) {
    const events = journeys[id]?.events ?? [];
    // One created directly in a later stage was sent too; the wait is unknown then.
    const answer = events.find(({ toStatus }) => ANSWERS.includes(toStatus));
    const applied = events.find(({ toStatus }) => toStatus === 'applied');

    if (applied || answer) {
      sent += 1;
    }
    if (answer) {
      waits.push(
        applied ? (Date.parse(answer.changedAt) - Date.parse(applied.changedAt)) / DAY : NaN,
      );
    }
  }

  const known = waits.filter((days) => !Number.isNaN(days)).sort((a, b) => a - b);
  const middle = Math.floor(known.length / 2);
  const median =
    known.length % 2 ? known[middle] : ((known[middle - 1] ?? 0) + (known[middle] ?? 0)) / 2;

  return {
    sent,
    answered: waits.length,
    daysToAnswer: known.length > 0 ? Math.round(median) : null,
  };
};

export const describeSummary = ({ sent, answered, daysToAnswer }: SearchSummary) => {
  if (sent === 0) {
    return 'Nothing sent yet';
  }
  const wait =
    daysToAnswer === null ? '' : `. The first answer usually takes ${formatDays(daysToAnswer)}`;
  return `${sent} sent, ${answered === 0 ? 'none' : answered} answered${wait}`;
};

export const matchesSearch = (application: Application, query: string) => {
  const text = [application.company, application.position, application.platform]
    .join(' ')
    .toLocaleLowerCase();
  return query
    .toLocaleLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
};
