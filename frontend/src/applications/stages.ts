import type { ApplicationStatus } from '../api/types.ts';

type Stage = {
  label: string;
  // Full class names: Tailwind only generates the classes it finds written in the code.
  text: string;
  fill: string;
  stroke: string;
};

export const STAGES: Record<ApplicationStatus, Stage> = {
  saved: {
    label: 'Saved',
    text: 'text-stage-saved',
    fill: 'fill-stage-saved',
    stroke: 'stroke-stage-saved',
  },
  applied: {
    label: 'Applied',
    text: 'text-stage-applied',
    fill: 'fill-stage-applied',
    stroke: 'stroke-stage-applied',
  },
  technical_test: {
    label: 'Technical test',
    text: 'text-stage-test',
    fill: 'fill-stage-test',
    stroke: 'stroke-stage-test',
  },
  interview: {
    label: 'Interview',
    text: 'text-stage-interview',
    fill: 'fill-stage-interview',
    stroke: 'stroke-stage-interview',
  },
  offer: {
    label: 'Offer',
    text: 'text-stage-offer',
    fill: 'fill-stage-offer',
    stroke: 'stroke-stage-offer',
  },
  rejected: {
    label: 'Rejected',
    text: 'text-stage-closed',
    fill: 'fill-stage-closed',
    stroke: 'stroke-stage-closed',
  },
  withdrawn: {
    label: 'Withdrawn',
    text: 'text-stage-closed',
    fill: 'fill-stage-closed',
    stroke: 'stroke-stage-closed',
  },
};

export const ACTIVE_STATUSES = [
  'saved',
  'applied',
  'technical_test',
  'interview',
  'offer',
] as const satisfies ApplicationStatus[];

export const CLOSED_STATUSES = ['rejected', 'withdrawn'] as const satisfies ApplicationStatus[];

export const isClosed = (status: ApplicationStatus) =>
  (CLOSED_STATUSES as readonly ApplicationStatus[]).includes(status);

// Same table as the API (application-status.service.ts), which is the one that decides.
// Here it only avoids offering a move that would be rejected.
export const TRANSITIONS: Record<ApplicationStatus, readonly ApplicationStatus[]> = {
  saved: ['applied', 'withdrawn'],
  applied: ['technical_test', 'interview', 'offer', 'rejected', 'withdrawn'],
  technical_test: ['interview', 'offer', 'rejected', 'withdrawn'],
  interview: ['technical_test', 'offer', 'rejected', 'withdrawn'],
  offer: ['rejected', 'withdrawn'],
  rejected: [],
  withdrawn: [],
};
