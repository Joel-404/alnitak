// The JSON the API returns. Dates are ISO strings and ids are strings (BIGINT in the database).

export type User = {
  id: string;
  email: string;
  name: string;
};

export type AuthResult = {
  token: string;
  tokenType: 'Bearer';
  // Seconds
  expiresIn: number;
  user: User;
};

export type ApplicationStatus =
  'saved' | 'applied' | 'technical_test' | 'interview' | 'offer' | 'rejected' | 'withdrawn';

export type WorkMode = 'remote' | 'hybrid' | 'onsite';

export type Application = {
  id: string;
  company: string;
  position: string;
  jobUrl: string | null;
  jobDescription: string | null;
  platform: string | null;
  workMode: WorkMode | null;
  status: ApplicationStatus;
  // Date only, such as 2026-12-23
  appliedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ApplicationPage = {
  items: Application[];
  total: number;
  limit: number;
  offset: number;
};

export type ApplicationEvent = {
  id: string;
  // null for the first event, when the application was created
  fromStatus: ApplicationStatus | null;
  toStatus: ApplicationStatus;
  note: string | null;
  changedAt: string;
};

export type ApplicationJourney = {
  applicationId: string;
  latestScore: number | null;
  // Oldest first
  events: ApplicationEvent[];
};

export type ResumeSummary = {
  id: string;
  title: string;
  contentLength: number;
  createdAt: string;
  updatedAt: string;
};

export type MatchAnalysis = {
  id: string;
  applicationId: string;
  // null when the CV was deleted afterwards
  resumeId: string | null;
  score: number;
  verdict: 'strong' | 'partial' | 'weak';
  summary: string;
  strengths: { point: string; evidence: string }[];
  gaps: { requirement: string; importance: 'must_have' | 'nice_to_have'; detail: string }[];
  suggestions: string[];
  model: string;
  createdAt: string;
};

export type Resume = Omit<ResumeSummary, 'contentLength'> & { content: string };

// What the forms send. When editing, null clears a field.
export type ApplicationInput = Pick<Application, 'company' | 'position'> &
  Pick<Application, 'jobUrl' | 'jobDescription' | 'platform' | 'workMode' | 'appliedAt'>;
