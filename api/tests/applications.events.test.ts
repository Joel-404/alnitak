import './setup.ts';
import { randomUUID } from 'node:crypto';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.ts';
import { pool } from '../src/db/pool.ts';
import { createApplicationsRepository } from '../src/repositories/applications.repository.ts';

const applications = createApplicationsRepository(pool);
const password = 'correct-horse-battery';

const registerAndLogin = async () => {
  const email = `user-${randomUUID()}@example.com`;
  await request(app).post('/auth/register').send({ email, password, name: 'Joel' });
  const res = await request(app).post('/auth/login').send({ email, password });
  return { token: res.body.token as string, userId: res.body.user.id as string };
};

const createApplication = (userId: string) =>
  applications.create(userId, { company: 'Acme', position: 'Backend Developer', status: 'saved' });

const getEvents = (token: string, id: string) =>
  request(app).get(`/applications/${id}/events`).set('Authorization', `Bearer ${token}`);

describe('GET /applications/:id/events', () => {
  it('returns the status timeline oldest first', async () => {
    const { token, userId } = await registerAndLogin();
    const application = await createApplication(userId);
    for (const [status, note] of [
      ['applied', undefined],
      ['interview', 'Phone screen'],
      ['offer', undefined],
    ] as const) {
      const res = await request(app)
        .post(`/applications/${application.id}/status`)
        .set('Authorization', `Bearer ${token}`)
        .send({ status, note });
      assert.equal(res.status, 200);
    }

    const res = await getEvents(token, application.id);

    assert.equal(res.status, 200);
    assert.deepEqual(
      res.body.events.map((event: Record<string, unknown>) => [
        event.fromStatus,
        event.toStatus,
        event.note,
      ]),
      [
        [null, 'saved', null],
        ['saved', 'applied', null],
        ['applied', 'interview', 'Phone screen'],
        ['interview', 'offer', null],
      ],
    );
    const times = res.body.events.map((event: { changedAt: string }) =>
      Date.parse(event.changedAt),
    );
    assert.deepEqual(
      times,
      [...times].sort((a, b) => a - b),
    );
    assert.equal(typeof res.body.events[0].id, 'string');
    assert.equal(res.body.events[0].applicationId, undefined);
  });

  it('returns 404 for another user application', async () => {
    const owner = await registerAndLogin();
    const other = await registerAndLogin();
    const application = await createApplication(owner.userId);

    const res = await getEvents(other.token, application.id);

    assert.equal(res.status, 404);
    assert.equal(res.body.error.message, 'Application not found');
  });

  it('returns 404 for an id that does not exist', async () => {
    const { token } = await registerAndLogin();

    const res = await getEvents(token, '999999999999');

    assert.equal(res.status, 404);
  });

  it('returns 400 for a malformed id', async () => {
    const { token } = await registerAndLogin();

    const res = await getEvents(token, '0');

    assert.equal(res.status, 400);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).get('/applications/1/events');

    assert.equal(res.status, 401);
  });
});
