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
  return res.body.token as string;
};

const create = async (token: string) => {
  const res = await request(app)
    .post('/applications')
    .set('Authorization', `Bearer ${token}`)
    .send({ company: 'Acme', position: 'Dev', jobUrl: 'https://jobs.example.com/1' });
  assert.equal(res.status, 201);
  return res.body.application;
};

const get = (token: string, id: string) =>
  request(app).get(`/applications/${id}`).set('Authorization', `Bearer ${token}`);

describe('GET /applications/:id', () => {
  it('returns the application to its owner', async () => {
    const token = await registerAndLogin();
    const created = await create(token);

    const res = await get(token, created.id);

    assert.equal(res.status, 200);
    assert.deepEqual(res.body.application, created);
  });

  it('returns 404 for an id that does not exist', async () => {
    const token = await registerAndLogin();

    const res = await get(token, '999999999999');

    assert.equal(res.status, 404);
    assert.equal(res.body.error.message, 'Application not found');
  });

  it('returns the same 404 for another user application', async () => {
    const owner = await registerAndLogin();
    const stranger = await registerAndLogin();
    const created = await create(owner);

    const res = await get(stranger, created.id);

    assert.equal(res.status, 404);
    assert.equal(res.body.error.message, 'Application not found');
  });

  it('returns 400 for a malformed id', async () => {
    const token = await registerAndLogin();

    const res = await get(token, 'abc');

    assert.equal(res.status, 400);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).get('/applications/1');

    assert.equal(res.status, 401);
  });
});
