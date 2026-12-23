import './setup.ts';
import { before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createFakeLlmClient } from '../src/ai/fake-llm-client.ts';
import { createApp } from '../src/app.ts';
import { pool } from '../src/db/pool.ts';
import { DEMO_ANALYSIS_MODEL, demoData } from '../src/demo/demo-data.ts';
import { seedDemo } from '../src/demo/seed-demo.ts';
import { createAuthService } from '../src/services/auth.service.ts';
import { createUsersRepository } from '../src/repositories/users.repository.ts';
import { registerAndLogin } from './helpers.ts';

// A model that must never be called: any call would be recorded here.
const llm = createFakeLlmClient({ respond: () => assert.fail('the demo called the model') });
const app = createApp({ llm: llm.client });

const demoLogin = async () => {
  const res = await request(app).post('/auth/demo');
  assert.equal(res.status, 200);
  return { Authorization: `Bearer ${res.body.token}` };
};

type Item = { id: string; company: string; status: string; updatedAt: string };

const listApplications = async (auth: Record<string, string>) => {
  const res = await request(app).get('/applications').set(auth);
  assert.equal(res.status, 200);
  return res.body.items as Item[];
};

const resumeIdOf = async (auth: Record<string, string>) =>
  (await request(app).get('/resumes').set(auth)).body.items[0].id as string;

describe('demo mode', () => {
  before(async () => {
    await seedDemo(pool);
  });

  it('gives a token without an account, and the demo account has data to explore', async () => {
    const auth = await demoLogin();

    const me = await request(app).get('/auth/me').set(auth);
    const items = await listApplications(auth);

    assert.equal(me.body.user.name, demoData.user.name);
    assert.equal(items.length, demoData.applications.length);
    assert.deepEqual(
      items.map((a) => `${a.company}: ${a.status}`).sort(),
      demoData.applications.map((a) => `${a.company}: ${a.events.at(-1)?.to}`).sort(),
    );

    const interview = items.find((a) => a.status === 'interview')!;
    const events = await request(app).get(`/applications/${interview.id}/events`).set(auth);
    assert.equal(events.status, 200);
    assert.match(JSON.stringify(events.body), /technical_test/);
  });

  it('refuses every write with 403 and changes nothing', async () => {
    const auth = await demoLogin();
    const before = await listApplications(auth);
    const id = before[0].id;
    const resumeId = await resumeIdOf(auth);

    const writes = [
      request(app).post('/applications').send({ company: 'X', position: 'Y' }),
      request(app).patch(`/applications/${id}`).send({ company: 'Hacked' }),
      request(app).delete(`/applications/${id}`),
      request(app).post(`/applications/${id}/status`).send({ status: 'withdrawn' }),
      request(app).post('/resumes').send({ title: 'X', content: 'Y' }),
      request(app).patch(`/resumes/${resumeId}`).send({ title: 'Hacked' }),
      request(app).delete(`/resumes/${resumeId}`),
    ];

    for (const write of writes) {
      const res = await write.set(auth);
      assert.equal(res.status, 403, `${write.method} ${write.url}`);
      assert.equal(res.body.error.message, 'The demo account is read-only');
    }

    assert.deepEqual(await listApplications(auth), before);
    assert.equal(await resumeIdOf(auth), resumeId);
  });

  it('answers a match from the stored analysis, labeled as a sample, without calling the model', async () => {
    const auth = await demoLogin();
    const items = await listApplications(auth);
    const resumeId = await resumeIdOf(auth);
    const target = items.find((a) => a.company === 'Orbita Pagos')!;

    const res = await request(app)
      .post(`/applications/${target.id}/match`)
      .set(auth)
      .send({ resumeId });

    assert.equal(res.status, 200);
    assert.equal(res.body.cached, true);
    assert.equal(res.body.analysis.score, 88);
    assert.equal(res.body.analysis.model, DEMO_ANALYSIS_MODEL);
    assert.equal(llm.calls.length, 0);
  });

  it('answers 403 for a match with nothing stored, and works with no AI configured', async () => {
    const auth = await demoLogin();
    const items = await listApplications(auth);
    const resumeId = await resumeIdOf(auth);
    const without = items.find((a) => a.company === 'Faro Labs')!;
    const withAnalysis = items.find((a) => a.company === 'Nimbo Cloud')!;

    const missing = await request(app)
      .post(`/applications/${without.id}/match`)
      .set(auth)
      .send({ resumeId });
    const noAi = await request(createApp({ llm: null }))
      .post(`/applications/${withAnalysis.id}/match`)
      .set(auth)
      .send({ resumeId });

    assert.equal(missing.status, 403);
    assert.match(missing.body.error.message, /stored analyses/);
    assert.equal(noAi.status, 200);
    assert.equal(llm.calls.length, 0);
  });

  it('cannot see other users, and they cannot see the demo', async () => {
    const auth = await demoLogin();
    const { token } = await registerAndLogin();
    const user = { Authorization: `Bearer ${token}` };
    const created = await request(app)
      .post('/applications')
      .set(user)
      .send({ company: 'Private', position: 'Dev', jobDescription: 'Secret' });
    assert.equal(created.status, 201);
    const demoId = (await listApplications(auth))[0].id;
    const demoResumeId = await resumeIdOf(auth);
    const privateId = created.body.application.id;

    const demoReads = await request(app).get(`/applications/${privateId}`).set(auth);
    const demoMatches = await request(app)
      .post(`/applications/${privateId}/match`)
      .set(auth)
      .send({ resumeId: demoResumeId });
    const userReads = await request(app).get(`/applications/${demoId}`).set(user);

    assert.equal(demoReads.status, 404);
    assert.equal(demoMatches.status, 404);
    assert.equal(userReads.status, 404);
  });

  it('can be seeded again: one demo user, no duplicated data, old tokens still valid', async () => {
    const auth = await demoLogin();

    await seedDemo(pool);

    const { rows } = await pool.query<{ n: number }>(
      'SELECT count(*)::int AS n FROM users WHERE is_demo',
    );
    assert.equal(rows[0].n, 1);
    assert.equal((await listApplications(auth)).length, demoData.applications.length);
  });

  it('answers 503 when the demo user was never created', async () => {
    const users = { ...createUsersRepository(pool), findDemo: async () => null };

    await assert.rejects(createAuthService(users).demo(), { status: 503 });
  });
});
