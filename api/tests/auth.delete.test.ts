import './setup.ts';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createFakeLlmClient } from '../src/ai/fake-llm-client.ts';
import { createApp } from '../src/app.ts';
import { pool } from '../src/db/pool.ts';
import { registerAndLogin, TEST_PASSWORD } from './helpers.ts';

const newApp = () => {
  const { client } = createFakeLlmClient({
    respond: () => ({
      score: 50,
      verdict: 'partial',
      summary: 'Half of it',
      strengths: [],
      gaps: [],
      suggestions: [],
    }),
  });
  return createApp({ llm: client });
};

type App = ReturnType<typeof newApp>;

// One row in every table that belongs to the user.
const userWithData = async (app: App) => {
  const user = await registerAndLogin();
  const auth = { Authorization: `Bearer ${user.token}` };
  const application = await request(app)
    .post('/applications')
    .set(auth)
    .send({ company: 'Acme', position: 'Backend', jobDescription: 'Node.js' });
  const resume = await request(app)
    .post('/resumes')
    .set(auth)
    .send({ title: 'CV', content: 'Node.js' });
  const match = await request(app)
    .post(`/applications/${application.body.application.id}/match`)
    .set(auth)
    .send({ resumeId: resume.body.resume.id });
  assert.equal(match.status, 201);
  return { ...user, auth, applicationId: application.body.application.id as string };
};

const countRows = async (userId: string, applicationId: string) => {
  const { rows } = await pool.query<Record<string, string>>(
    `SELECT (SELECT count(*) FROM users WHERE id = $1) AS users,
            (SELECT count(*) FROM applications WHERE user_id = $1) AS applications,
            (SELECT count(*) FROM application_events WHERE application_id = $2) AS events,
            (SELECT count(*) FROM resumes WHERE user_id = $1) AS resumes,
            (SELECT count(*) FROM match_analyses WHERE user_id = $1) AS analyses,
            (SELECT count(*) FROM ai_usage WHERE user_id = $1) AS usage`,
    [userId, applicationId],
  );
  return Object.values(rows[0]).map(Number);
};

const deleteAccount = (app: App, auth: Record<string, string>, body: object) =>
  request(app).delete('/auth/me').set(auth).send(body);

describe('DELETE /auth/me', () => {
  it('deletes the account and every row that belongs to it, and nothing else', async () => {
    const app = newApp();
    const user = await userWithData(app);
    const other = await userWithData(app);

    const res = await deleteAccount(app, user.auth, { password: TEST_PASSWORD });

    assert.equal(res.status, 204);
    assert.deepEqual(await countRows(user.userId, user.applicationId), [0, 0, 0, 0, 0, 0]);
    assert.deepEqual(await countRows(other.userId, other.applicationId), [1, 1, 1, 1, 1, 1]);
  });

  it('deletes nothing with a wrong or missing password', async () => {
    const app = newApp();
    const user = await userWithData(app);

    assert.equal((await deleteAccount(app, user.auth, { password: 'wrong' })).status, 403);
    assert.equal((await deleteAccount(app, user.auth, {})).status, 400);
    assert.deepEqual(await countRows(user.userId, user.applicationId), [1, 1, 1, 1, 1, 1]);
  });

  it('leaves the old token useless, also to create things', async () => {
    const app = newApp();
    const { auth, email } = await userWithData(app);
    await deleteAccount(app, auth, { password: TEST_PASSWORD });

    const attempts = [
      request(app).get('/auth/me').set(auth),
      request(app).post('/applications').set(auth).send({ company: 'A', position: 'B' }),
      request(app).post('/resumes').set(auth).send({ title: 'A', content: 'B' }),
      deleteAccount(app, auth, { password: TEST_PASSWORD }),
      request(app).post('/auth/login').send({ email, password: TEST_PASSWORD }),
    ];

    for (const { status } of await Promise.all(attempts)) {
      assert.equal(status, 401);
    }
  });

  it('counts wrong passwords together with failed logins', async () => {
    const app = newApp();
    const { auth, email } = await registerAndLogin().then((user) => ({
      ...user,
      auth: { Authorization: `Bearer ${user.token}` },
    }));
    for (let i = 0; i < 5; i += 1) {
      await deleteAccount(app, auth, { password: 'wrong' });
      await request(app).post('/auth/login').send({ email, password: 'wrong' });
    }

    assert.equal((await deleteAccount(app, auth, { password: TEST_PASSWORD })).status, 429);
  });

  it('requires a token', async () => {
    const res = await request(newApp()).delete('/auth/me').send({ password: TEST_PASSWORD });

    assert.equal(res.status, 401);
  });
});
