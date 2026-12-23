import type { MatchAnalysisResult } from '../ai/prompts/match-analysis.ts';
import type { ApplicationStatus, WorkMode } from '../schemas/applications.schemas.ts';

export type DemoEvent = {
  to: ApplicationStatus;
  daysAgo: number;
  note?: string;
};

export type DemoApplication = {
  company: string;
  position: string;
  jobDescription: string;
  platform: string;
  workMode: WorkMode;
  // Oldest first. The last one is the current status.
  events: [DemoEvent, ...DemoEvent[]];
  analysis?: MatchAnalysisResult;
};

export type DemoData = {
  user: { email: string; name: string };
  resume: { title: string; content: string };
  applications: DemoApplication[];
};

// The sample analyses were written by hand, and the API says so in their `model` field.
export const DEMO_ANALYSIS_MODEL = 'handwritten-sample';
export const DEMO_PROMPT_VERSION = 'sample';

// Every person and company here is invented.
export const demoData: DemoData = {
  // Not a valid address on purpose: nobody can register it first or log in with it.
  user: { email: 'demo@alnitak', name: 'Valentina Rojas (demo)' },

  resume: {
    title: 'Backend CV',
    content: `Valentina Rojas - Backend Developer
Cali, Colombia

EXPERIENCE
Backend Developer, Ceiba Logistics (2 years)
- Built REST APIs with Node.js, TypeScript and Express for shipment tracking.
- Designed PostgreSQL schemas and wrote versioned SQL migrations.
- Wrote integration tests with supertest and ran them in GitHub Actions on every pull request.

Junior Developer, Nube Clara (1 year)
- Maintained internal tools in JavaScript and MySQL.
- Fixed bugs reported by the support team.

SKILLS
Node.js, TypeScript, Express, PostgreSQL, MySQL, Git, GitHub Actions.

LANGUAGES
Spanish (native), English (B2).`,
  },

  applications: [
    {
      company: 'Orbita Pagos',
      position: 'Backend Developer (Node.js)',
      jobDescription: `Backend Developer for our payments API.
Requirements: 2+ years with Node.js and TypeScript, REST API design, PostgreSQL, automated testing.
Nice to have: Redis.`,
      platform: 'LinkedIn',
      workMode: 'remote',
      events: [
        { to: 'saved', daysAgo: 21 },
        { to: 'applied', daysAgo: 20, note: 'Sent the backend CV' },
        { to: 'technical_test', daysAgo: 14, note: 'Take-home: a small payments API' },
        { to: 'interview', daysAgo: 6, note: 'Call with the backend lead' },
      ],
      analysis: {
        score: 88,
        verdict: 'strong',
        summary:
          'The CV covers every required point: Node.js and TypeScript in production, REST APIs, PostgreSQL and automated tests. Only the optional Redis is missing.',
        strengths: [
          {
            point: 'REST APIs in the exact stack of the offer',
            evidence: 'Built REST APIs with Node.js, TypeScript and Express for shipment tracking.',
          },
          {
            point: 'PostgreSQL schema design',
            evidence: 'Designed PostgreSQL schemas and wrote versioned SQL migrations.',
          },
          {
            point: 'Automated testing in CI',
            evidence:
              'Wrote integration tests with supertest and ran them in GitHub Actions on every pull request.',
          },
        ],
        gaps: [
          {
            requirement: 'Redis',
            importance: 'nice_to_have',
            detail: 'The CV does not mention Redis or any other cache.',
          },
        ],
        suggestions: [
          'Add a number to the shipment tracking API, such as requests per day, if you have one.',
          'Move the testing bullet up: the offer asks for automated testing explicitly.',
        ],
      },
    },
    {
      company: 'Nimbo Cloud',
      position: 'Platform Engineer',
      jobDescription: `Platform Engineer.
Requirements: Kubernetes in production, AWS, Terraform, Node.js or Go.
Nice to have: PostgreSQL administration.`,
      platform: 'Company website',
      workMode: 'hybrid',
      events: [
        { to: 'saved', daysAgo: 18 },
        { to: 'applied', daysAgo: 17 },
        { to: 'rejected', daysAgo: 9, note: 'They need Kubernetes experience' },
      ],
      analysis: {
        score: 34,
        verdict: 'weak',
        summary:
          'The CV shows solid Node.js experience, but none of the three infrastructure requirements: Kubernetes, AWS and Terraform. Those are the core of the role.',
        strengths: [
          {
            point: 'Node.js, one of the two accepted languages',
            evidence: 'Built REST APIs with Node.js, TypeScript and Express for shipment tracking.',
          },
        ],
        gaps: [
          {
            requirement: 'Kubernetes in production',
            importance: 'must_have',
            detail: 'The CV does not mention containers or orchestration.',
          },
          {
            requirement: 'AWS',
            importance: 'must_have',
            detail: 'No cloud provider appears in the CV.',
          },
          {
            requirement: 'Terraform',
            importance: 'must_have',
            detail: 'No infrastructure as code appears in the CV.',
          },
        ],
        suggestions: [
          'Present the GitHub Actions work as delivery automation, the closest experience to this role.',
        ],
      },
    },
    {
      company: 'Tienda Andina',
      position: 'Desarrolladora Full Stack',
      jobDescription: `Buscamos Desarrollador(a) Full Stack.
Requisitos: Node.js, bases de datos SQL, React.
Deseable: experiencia en comercio electrónico.`,
      platform: 'Computrabajo',
      workMode: 'onsite',
      events: [
        { to: 'saved', daysAgo: 8 },
        { to: 'applied', daysAgo: 7, note: 'Apliqué con la hoja de vida de backend' },
      ],
      analysis: {
        score: 61,
        verdict: 'partial',
        summary:
          'La hoja de vida cubre bien la parte de backend: Node.js y bases de datos SQL. Falta React, que es un requisito, y no hay experiencia en comercio electrónico.',
        strengths: [
          {
            point: 'Node.js en producción',
            evidence: 'Built REST APIs with Node.js, TypeScript and Express for shipment tracking.',
          },
          {
            point: 'Bases de datos SQL',
            evidence: 'Designed PostgreSQL schemas and wrote versioned SQL migrations.',
          },
        ],
        gaps: [
          {
            requirement: 'React',
            importance: 'must_have',
            detail: 'La hoja de vida no menciona React ni otro framework de frontend.',
          },
          {
            requirement: 'Experiencia en comercio electrónico',
            importance: 'nice_to_have',
            detail: 'La experiencia mostrada es en logística y herramientas internas.',
          },
        ],
        suggestions: [
          'Aclara si las herramientas internas de Nube Clara tenían interfaz web: es lo más cercano a frontend.',
        ],
      },
    },
    {
      // No analysis: shows what the demo answers when there is nothing stored.
      company: 'Faro Labs',
      position: 'Junior Backend Developer',
      jobDescription: `Junior Backend Developer.
Requirements: JavaScript or TypeScript, SQL, Git.`,
      platform: 'LinkedIn',
      workMode: 'remote',
      events: [{ to: 'saved', daysAgo: 1 }],
    },
  ],
};
