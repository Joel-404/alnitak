import './setup.ts';
import { randomUUID } from 'node:crypto';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.ts';

const password = 'correct-horse-battery';

const registerAndLogin = async () => {
  const email = `user-${randomUUID()}@example.com`;
  await request(app).post('/auth/register').send({ email, password, name: 'Joel' });
  const res = await request(app).post('/auth/login').send({ email, password });
  return { token: res.body.token as string, userId: res.body.user.id as string };
};

const createApplication = (token: string, body: object) =>
  request(app).post('/applications').set('Authorization', `Bearer ${token}`).send(body);

describe('POST /applications', () => {
  it('creates an application with default values', async () => {
    const { token } = await registerAndLogin();

    const res = await createApplication(token, {
      company: 'Anthropic',
      position: 'Software Engineer',
    });

    assert.equal(res.status, 201);
    assert.match(res.body.application.id, /^\d+$/);
    assert.equal(res.body.application.company, 'Anthropic');
    assert.equal(res.body.application.status, 'saved');
    assert.equal(res.body.application.jobUrl, null);
    assert.equal(res.body.application.appliedAt, null);
  });

  it('returns applied_at as the same date that was sent', async () => {
    const { token } = await registerAndLogin();

    const res = await createApplication(token, {
      company: 'Acme',
      position: 'Backend Developer',
      status: 'applied',
      appliedAt: '2026-12-01',
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.application.appliedAt, '2026-12-01');
  });

  it('returns 400 when company is missing', async () => {
    const { token } = await registerAndLogin();

    const res = await createApplication(token, { position: 'Dev' });

    assert.equal(res.status, 400);
    assert.ok(res.body.error.details.company);
  });

  it('returns 400 for a job URL that is not http or https', async () => {
    const { token } = await registerAndLogin();

    const res = await createApplication(token, {
      company: 'Acme',
      position: 'Dev',
      jobUrl: 'javascript:alert(1)',
    });

    assert.equal(res.status, 400);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).post('/applications').send({ company: 'Acme', position: 'Dev' });

    assert.equal(res.status, 401);
  });

  it('ignores a userId sent in the body', async () => {
    const victim = await registerAndLogin();
    const attacker = await registerAndLogin();

    const res = await createApplication(attacker.token, {
      company: 'Acme',
      position: 'Dev',
      userId: victim.userId,
    });

    assert.equal(res.status, 201);
    const victimList = await request(app)
      .get(`/applications/${res.body.application.id}/events`)
      .set('Authorization', `Bearer ${victim.token}`);
    assert.equal(victimList.status, 404);
  });
});
