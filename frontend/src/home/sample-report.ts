import type { Report } from '../matches/analysis-report.tsx';

// Written by hand, like the analyses of the demo account. The page says it is a sample.
export const sampleReport: Report = {
  score: 74,
  verdict: 'partial',
  summary:
    'The CV covers the core of the role: APIs in Node.js and PostgreSQL. Docker is required and does not appear, so expect a question about it.',
  strengths: [
    {
      point: 'REST APIs in the stack of the offer',
      evidence: 'Built REST APIs with Node.js, TypeScript and Express for shipment tracking.',
    },
    {
      point: 'PostgreSQL schema design',
      evidence: 'Designed PostgreSQL schemas and wrote versioned SQL migrations.',
    },
  ],
  gaps: [
    {
      requirement: 'Docker',
      importance: 'must_have',
      detail: 'The offer asks for it in production. The CV does not mention containers.',
    },
    {
      requirement: 'Redis',
      importance: 'nice_to_have',
      detail: 'No cache of any kind appears in the CV.',
    },
  ],
  suggestions: [
    'Move the shipment tracking API to the top: it is the closest project to this role.',
    'Add a number to it, such as requests per day, if you have one.',
  ],
};
