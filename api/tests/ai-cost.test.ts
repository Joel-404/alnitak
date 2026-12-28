import './setup.ts';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createFakeLlmClient } from '../src/ai/fake-llm-client.ts';
import { LlmError, type LlmClient, type LlmErrorKind } from '../src/ai/llm-client.ts';
import type { MatchAnalysisResult } from '../src/ai/prompts/match-analysis.ts';
import { createApp } from '../src/app.ts';
import { pool } from '../src/db/pool.ts';
import { registerAndLogin } from './helpers.ts';

const answer: MatchAnalysisResult = {
  score: 70,
  verdict: 'partial',
  summary: 'Good base, missing Kubernetes.',
  strengths: [{ point: 'Node.js', evidence: 'Built APIs with Node.js' }],
  gaps: [{ requirement: 'Kubernetes', importance: 'must_have', detail: 'Not in the CV' }],
  suggestions: ['Lead with the API project'],
};

type App = ReturnType<typeof createApp>;

const newUser = async (app: App) => {
  const { token, userId } = await registerAndLogin();
  const auth = { Authorization: `Bearer ${token}` };
  const resume = await request(app)
    .post('/resumes')
    .set(auth)
    .send({ title: 'CV', content: 'Node.js developer. Built APIs with Node.js.' });
  return { auth, userId, resumeId: resume.body.resume.id as string };
};

const newApplication = async (app: App, auth: Record<string, string>, description: string) => {
  const res = await request(app)
    .post('/applications')
    .set(auth)
    .send({ company: 'Acme', position: 'Backend', jobDescription: description });
  return res.body.application.id as string;
};

const analyze = (app: App, auth: Record<string, string>, applicationId: string, resumeId: string) =>
  request(app).post(`/applications/${applicationId}/match`).set(auth).send({ resumeId });

describe('AI cost control', () => {
  it('returns the stored analysis for an identical request without calling the model', async () => {
    const fake = createFakeLlmClient({ respond: () => answer });
    const app = createApp({ llm: fake.client });
    const { auth, resumeId } = await newUser(app);
    const applicationId = await newApplication(app, auth, 'Node.js and Kubernetes');

    const first = await analyze(app, auth, applicationId, resumeId);
    const second = await analyze(app, auth, applicationId, resumeId);

    assert.equal(first.status, 201);
    assert.equal(first.body.cached, false);
    assert.equal(second.status, 200);
    assert.equal(second.body.cached, true);
    assert.equal(second.body.analysis.id, first.body.analysis.id);
    assert.equal(fake.calls.length, 1);
  });

  it('calls the model again when the job description changes', async () => {
    const fake = createFakeLlmClient({ respond: () => answer });
    const app = createApp({ llm: fake.client });
    const { auth, resumeId } = await newUser(app);
    const applicationId = await newApplication(app, auth, 'Node.js and Kubernetes');

    await analyze(app, auth, applicationId, resumeId);
    await request(app)
      .patch(`/applications/${applicationId}`)
      .set(auth)
      .send({ jobDescription: 'Node.js, Kubernetes and Terraform' });
    const res = await analyze(app, auth, applicationId, resumeId);

    assert.equal(res.status, 201);
    assert.equal(fake.calls.length, 2);
  });

  it('returns 429 after the daily limit of real calls, but still serves cached answers', async () => {
    const fake = createFakeLlmClient({ respond: () => answer });
    const app = createApp({ llm: fake.client, aiDailyLimit: 2 });
    const { auth, resumeId } = await newUser(app);
    const first = await newApplication(app, auth, 'Offer one');
    const second = await newApplication(app, auth, 'Offer two');
    const third = await newApplication(app, auth, 'Offer three');

    assert.equal((await analyze(app, auth, first, resumeId)).status, 201);
    assert.equal((await analyze(app, auth, second, resumeId)).status, 201);
    const blocked = await analyze(app, auth, third, resumeId);
    const cached = await analyze(app, auth, first, resumeId);

    assert.equal(blocked.status, 429);
    assert.equal(blocked.body.error.details.limit, 2);
    assert.match(blocked.body.error.details.resetsAt, /T00:00:00\.000Z$/);
    assert.equal(cached.status, 200);
    assert.equal(fake.calls.length, 2);
  });

  it('counts only today (UTC) and only the same user', async () => {
    const fake = createFakeLlmClient({ respond: () => answer });
    const app = createApp({ llm: fake.client, aiDailyLimit: 1 });
    const user = await newUser(app);
    const other = await newUser(app);
    const yesterdays = await newApplication(app, user.auth, 'Old offer');

    // An analysis made yesterday does not count against today's limit.
    await analyze(app, user.auth, yesterdays, user.resumeId);
    await pool.query(`UPDATE ai_usage SET day = day - 1 WHERE user_id = $1`, [user.userId]);
    const today = await analyze(
      app,
      user.auth,
      await newApplication(app, user.auth, 'New offer'),
      user.resumeId,
    );
    const otherUser = await analyze(
      app,
      other.auth,
      await newApplication(app, other.auth, 'Their offer'),
      other.resumeId,
    );

    assert.equal(today.status, 201);
    assert.equal(otherUser.status, 201);
  });

  it('never applies the quota or the cache across users', async () => {
    const fake = createFakeLlmClient({ respond: () => answer });
    const app = createApp({ llm: fake.client });
    const a = await newUser(app);
    const b = await newUser(app);

    await analyze(app, a.auth, await newApplication(app, a.auth, 'Same offer'), a.resumeId);
    const res = await analyze(
      app,
      b.auth,
      await newApplication(app, b.auth, 'Same offer'),
      b.resumeId,
    );

    assert.equal(res.body.cached, false);
    assert.equal(fake.calls.length, 2);
  });
});

// Three ways to get past the first version of the quota, which counted stored analyses.
describe('the daily quota cannot be bypassed', () => {
  it('with many requests at the same moment', async () => {
    const fake = createFakeLlmClient({ respond: () => answer });
    const app = createApp({ llm: fake.client, aiDailyLimit: 3 });
    const { auth, resumeId } = await newUser(app);
    const ids = await Promise.all(
      Array.from({ length: 12 }, (_, i) => newApplication(app, auth, `Offer ${i}`)),
    );

    const results = await Promise.all(ids.map((id) => analyze(app, auth, id, resumeId)));

    assert.equal(fake.calls.length, 3);
    assert.equal(results.filter(({ status }) => status === 429).length, 9);
  });

  it('by deleting the application after each analysis', async () => {
    const fake = createFakeLlmClient({ respond: () => answer });
    const app = createApp({ llm: fake.client, aiDailyLimit: 2 });
    const { auth, resumeId } = await newUser(app);

    for (let i = 0; i < 4; i += 1) {
      const id = await newApplication(app, auth, `Offer ${i}`);
      await analyze(app, auth, id, resumeId);
      await request(app).delete(`/applications/${id}`).set(auth);
    }

    assert.equal(fake.calls.length, 2);
  });

  it('with texts that make the model answer something unusable', async () => {
    const fake = createFakeLlmClient({ respond: () => ({ nonsense: true }) });
    const app = createApp({ llm: fake.client, aiDailyLimit: 2 });
    const { auth, resumeId } = await newUser(app);
    const id = await newApplication(app, auth, 'Offer');

    const statuses = [];
    for (let i = 0; i < 4; i += 1) {
      statuses.push((await analyze(app, auth, id, resumeId)).status);
    }

    assert.deepEqual(statuses, [502, 502, 429, 429]);
    assert.equal(fake.calls.length, 2);
  });
});

describe('failed calls', () => {
  const failing = (kind: LlmErrorKind): LlmClient => ({
    model: 'failing',
    generate: async () => {
      throw new LlmError(kind, 'failed on purpose');
    },
  });

  const usedAfter = async (kind: LlmErrorKind) => {
    const app = createApp({ llm: failing(kind) });
    const { auth, resumeId } = await newUser(app);
    await analyze(app, auth, await newApplication(app, auth, 'Offer'), resumeId);
    return (await request(app).get('/ai/usage').set(auth)).body.today.analyses;
  };

  it('are given back when the provider never answered', async () => {
    assert.equal(await usedAfter('unavailable'), 0);
    assert.equal(await usedAfter('rate_limited'), 0);
    assert.equal(await usedAfter('not_configured'), 0);
  });

  it('count when the provider may have billed them', async () => {
    assert.equal(await usedAfter('timeout'), 1);
    assert.equal(await usedAfter('refused'), 1);
  });
});

describe('deleting while the model answers', () => {
  it('returns 409 instead of failing with a 500', async () => {
    const fake = createFakeLlmClient({ respond: () => answer });
    let deleteResume = async () => {};
    const app = createApp({
      llm: {
        model: 'slow',
        generate: async (req) => {
          await deleteResume();
          return fake.client.generate(req);
        },
      },
    });
    const { auth, resumeId } = await newUser(app);
    deleteResume = async () => {
      await request(app).delete(`/resumes/${resumeId}`).set(auth);
    };

    const res = await analyze(app, auth, await newApplication(app, auth, 'Offer'), resumeId);

    assert.equal(res.status, 409);
  });
});

describe('GET /ai/usage', () => {
  it('reports today against the limit and the tokens used this month', async () => {
    const fake = createFakeLlmClient({
      respond: () => answer,
      usage: { inputTokens: 1200, outputTokens: 300 },
    });
    const app = createApp({ llm: fake.client, aiDailyLimit: 5 });
    const { auth, resumeId } = await newUser(app);
    const applicationId = await newApplication(app, auth, 'Offer');
    await analyze(app, auth, applicationId, resumeId);
    await analyze(app, auth, applicationId, resumeId);

    const res = await request(app).get('/ai/usage').set(auth);

    assert.equal(res.status, 200);
    assert.equal(res.body.today.analyses, 1);
    assert.equal(res.body.today.limit, 5);
    assert.match(res.body.today.resetsAt, /T00:00:00\.000Z$/);
    assert.deepEqual(
      {
        analyses: res.body.month.analyses,
        input: res.body.month.inputTokens,
        output: res.body.month.outputTokens,
      },
      { analyses: 1, input: 1200, output: 300 },
    );
  });

  it('returns 401 without a token', async () => {
    const res = await request(createApp({ llm: null })).get('/ai/usage');

    assert.equal(res.status, 401);
  });
});
