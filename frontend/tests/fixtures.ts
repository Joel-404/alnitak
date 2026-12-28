import type {
  Application,
  ApplicationJourney,
  ApplicationStatus,
  MatchAnalysis,
} from '../src/api/types.ts';

const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY).toISOString();

export const application = (
  id: string,
  company: string,
  status: ApplicationStatus,
  extra: Partial<Application> = {},
): Application => ({
  id,
  company,
  position: 'Backend Developer',
  jobUrl: null,
  jobDescription: null,
  platform: 'LinkedIn',
  workMode: 'remote',
  status,
  appliedAt: null,
  createdAt: daysAgo(30),
  updatedAt: daysAgo(1),
  ...extra,
});

export const journey = (
  applicationId: string,
  latestScore: number | null,
  ...steps: [ApplicationStatus, number, string?][]
): ApplicationJourney => ({
  applicationId,
  latestScore,
  events: steps.map(([toStatus, days, note], index) => ({
    id: `${applicationId}${index}`,
    fromStatus: steps[index - 1]?.[0] ?? null,
    toStatus,
    note: note ?? null,
    changedAt: daysAgo(days),
  })),
});

const applications = [
  application('1', 'Orbita Pagos', 'applied'),
  application('2', 'Faro Labs', 'saved', { position: 'Data Engineer', platform: null }),
  application('3', 'Nimbo Cloud', 'rejected'),
];

// What the workspace asks for when it opens.
export const workspaceRoutes = {
  'GET /applications': { items: applications, total: 3, limit: 100, offset: 0 },
  'GET /applications/journeys': {
    items: [
      journey('1', 88, ['saved', 12], ['applied', 10, 'Sent the backend CV']),
      journey('2', null, ['saved', 2]),
      journey('3', 34, ['applied', 20], ['rejected', 14]),
    ],
  },
};

export const analysis = (id: string, score: number, extra: Partial<MatchAnalysis> = {}) => ({
  id,
  applicationId: '1',
  resumeId: '7',
  score,
  verdict: 'partial',
  summary: `Summary of analysis ${id}`,
  strengths: [{ point: 'Node.js APIs', evidence: 'Built REST APIs with Express' }],
  gaps: [
    { requirement: 'Redis', importance: 'nice_to_have', detail: 'Not in the CV' },
    { requirement: 'Docker', importance: 'must_have', detail: 'Not in the CV either' },
  ],
  suggestions: ['Move the API project up'],
  model: 'claude-haiku-5-5',
  createdAt: daysAgo(3),
  ...extra,
});

export const resume = {
  id: '7',
  title: 'Backend CV',
  contentLength: 1200,
  createdAt: daysAgo(40),
  updatedAt: daysAgo(40),
};
