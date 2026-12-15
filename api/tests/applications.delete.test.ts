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
    .send({ company: 'Acme', position: 'Dev' });
  assert.equal(res.status, 201);
  return res.body.application.id as string;
};

const remove = (token: string, id: string) =>
  request(app).delete(`/applications/${id}`).set('Authorization', `Bearer ${token}`);

describe('DELETE /applications/:id', () => {
  it('deletes the application and its history', async () => {
    const token = await registerAndLogin();
    const id = await create(token);

    const res = await remove(token, id);

    assert.equal(res.status, 204);
    assert.equal(res.text, '');
    const get = await request(app)
      .get(`/applications/${id}`)
      .set('Authorization', `Bearer ${token}`);
    const events = await request(app)
      .get(`/applications/${id}/events`)
      .set('Authorization', `Bearer ${token}`);
    assert.equal(get.status, 404);
    assert.equal(events.status, 404);
  });

  it('returns 404 when deleting twice', async () => {
    const token = await registerAndLogin();
    const id = await create(token);

    await remove(token, id);
    const second = await remove(token, id);

    assert.equal(second.status, 404);
  });

  it('returns 404 for another user application and keeps it', async () => {
    const owner = await registerAndLogin();
    const stranger = await registerAndLogin();
    const id = await create(owner);

    const res = await remove(stranger, id);

    assert.equal(res.status, 404);
    const get = await request(app)
      .get(`/applications/${id}`)
      .set('Authorization', `Bearer ${owner}`);
    assert.equal(get.status, 200);
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).delete('/applications/1');

    assert.equal(res.status, 401);
  });
});
