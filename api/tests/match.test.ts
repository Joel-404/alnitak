import './setup.ts';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createFakeLlmClient } from '../src/ai/fake-llm-client.ts';
import {
  MATCH_PROMPT_VERSION,
  type MatchAnalysisResult,
} from '../src/ai/prompts/match-analysis.ts';
import { createApp } from '../src/app.ts';
import { registerAndLogin } from './helpers.ts';

const goodAnswer: MatchAnalysisResult = {
  score: 78,
  verdict: 'partial',
  summary: 'Solid backend profile; no production experience with Kubernetes.',
  strengths: [
    { point: 'Node.js and PostgreSQL', evidence: 'Built a REST API with Express and PostgreSQL' },
  ],
  gaps: [
    { requirement: 'Kubernetes', importance: 'must_have', detail: 'The CV does not mention it' },
  ],
  suggestions: ['Move the API project to the top of the CV'],
};

const jobDescription = 'Backend engineer. Required: Node.js, PostgreSQL, Kubernetes.';
const cvText = 'Backend developer. Built a REST API with Express and PostgreSQL.';

const setup = async (app: ReturnType<typeof createApp>, { withDescription = true } = {}) => {
  const { token } = await registerAndLogin();
  const auth = { Authorization: `Bearer ${token}` };

  const application = await request(app)
    .post('/applications')
    .set(auth)
    .send({
      company: 'Acme',
      position: 'Backend Engineer',
      ...(withDescription && { jobDescription }),
    });
  const resume = await request(app)
    .post('/resumes')
    .set(auth)
    .send({ title: 'CV', content: cvText });

  return { auth, applicationId: application.body.application.id, resumeId: resume.body.resume.id };
};

const analyze = (
  app: ReturnType<typeof createApp>,
  auth: Record<string, string>,
  applicationId: string,
  resumeId: string,
) => request(app).post(`/applications/${applicationId}/match`).set(auth).send({ resumeId });

describe('POST /applications/:id/match', () => {
  it('analyzes the CV against the offer, stores the result and reports token usage', async () => {
    const fake = createFakeLlmClient({ model: 'claude-test', respond: () => goodAnswer });
    const app = createApp({ llm: fake.client });
    const { auth, applicationId, resumeId } = await setup(app);

    const res = await analyze(app, auth, applicationId, resumeId);

    assert.equal(res.status, 201);
    assert.equal(res.body.analysis.score, 78);
    assert.equal(res.body.analysis.verdict, 'partial');
    assert.deepEqual(res.body.analysis.gaps, goodAnswer.gaps);
    assert.equal(res.body.analysis.applicationId, applicationId);
    assert.equal(res.body.analysis.resumeId, resumeId);
    assert.equal(res.body.analysis.model, 'claude-test');
    assert.equal(res.body.analysis.promptVersion, MATCH_PROMPT_VERSION);
    assert.deepEqual(res.body.analysis.usage, { inputTokens: 100, outputTokens: 50 });

    assert.equal(fake.calls.length, 1);
    assert.match(fake.calls[0].prompt, /<job_offer>[\s\S]*Kubernetes[\s\S]*<\/job_offer>/);
    assert.match(fake.calls[0].prompt, /<cv>[\s\S]*REST API with Express[\s\S]*<\/cv>/);
  });

  it('returns 422 when the application has no job description, without calling the model', async () => {
    const fake = createFakeLlmClient({ respond: () => goodAnswer });
    const app = createApp({ llm: fake.client });
    const { auth, applicationId, resumeId } = await setup(app, { withDescription: false });

    const res = await analyze(app, auth, applicationId, resumeId);

    assert.equal(res.status, 422);
    assert.equal(fake.calls.length, 0);
  });

  it('returns 404 for another user application or CV, without calling the model', async () => {
    const fake = createFakeLlmClient({ respond: () => goodAnswer });
    const app = createApp({ llm: fake.client });
    const mine = await setup(app);
    const theirs = await setup(app);

    const foreignApplication = await analyze(app, mine.auth, theirs.applicationId, mine.resumeId);
    const foreignResume = await analyze(app, mine.auth, mine.applicationId, theirs.resumeId);

    assert.equal(foreignApplication.status, 404);
    assert.equal(foreignApplication.body.error.message, 'Application not found');
    assert.equal(foreignResume.status, 404);
    assert.equal(foreignResume.body.error.message, 'Resume not found');
    assert.equal(fake.calls.length, 0);
  });

  it('returns 503 when AI is not configured', async () => {
    const app = createApp({ llm: null });
    const { auth, applicationId, resumeId } = await setup(app);

    const res = await analyze(app, auth, applicationId, resumeId);

    assert.equal(res.status, 503);
    assert.equal(res.body.error.message, 'AI features are not configured');
  });

  it('returns 502 and stores nothing when the model answer does not fit the schema', async () => {
    const fake = createFakeLlmClient({ respond: () => ({ ...goodAnswer, score: 140 }) });
    const app = createApp({ llm: fake.client });
    const { auth, applicationId, resumeId } = await setup(app);

    const res = await analyze(app, auth, applicationId, resumeId);
    const list = await request(app).get(`/applications/${applicationId}/matches`).set(auth);

    assert.equal(res.status, 502);
    assert.deepEqual(list.body.items, []);
  });

  it('returns 400 for a missing or malformed resumeId', async () => {
    const app = createApp({ llm: createFakeLlmClient({ respond: () => goodAnswer }).client });
    const { auth, applicationId } = await setup(app);

    const missing = await request(app)
      .post(`/applications/${applicationId}/match`)
      .set(auth)
      .send({});
    const malformed = await analyze(app, auth, applicationId, 'abc');

    assert.equal(missing.status, 400);
    assert.equal(malformed.status, 400);
  });

  it('returns 401 without a token', async () => {
    const app = createApp({ llm: null });

    const res = await request(app).post('/applications/1/match').send({ resumeId: '1' });

    assert.equal(res.status, 401);
  });
});

describe('GET /applications/:id/matches', () => {
  it('lists the analyses newest first and keeps them when the CV is deleted', async () => {
    let score = 60;
    const fake = createFakeLlmClient({ respond: () => ({ ...goodAnswer, score: score++ }) });
    const app = createApp({ llm: fake.client });
    const { auth, applicationId, resumeId } = await setup(app);
    await analyze(app, auth, applicationId, resumeId);
    // A changed CV is a new question, so it is analyzed again instead of served from the cache.
    await request(app)
      .patch(`/resumes/${resumeId}`)
      .set(auth)
      .send({ content: `${cvText} Docker.` });
    await analyze(app, auth, applicationId, resumeId);

    await request(app).delete(`/resumes/${resumeId}`).set(auth);
    const res = await request(app).get(`/applications/${applicationId}/matches`).set(auth);

    assert.equal(res.status, 200);
    assert.deepEqual(
      res.body.items.map((a: { score: number }) => a.score),
      [61, 60],
    );
    assert.equal(res.body.items[0].resumeId, null);
  });

  it('returns 404 for another user application', async () => {
    const app = createApp({ llm: null });
    const mine = await setup(app);
    const theirs = await setup(app);

    const res = await request(app)
      .get(`/applications/${theirs.applicationId}/matches`)
      .set(mine.auth);

    assert.equal(res.status, 404);
  });
});
