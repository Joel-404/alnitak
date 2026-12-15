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
    .send({ company: 'Acme', position: 'Dev', platform: 'LinkedIn' });
  assert.equal(res.status, 201);
  return res.body.application;
};

const patch = (token: string, id: string, body: object) =>
  request(app).patch(`/applications/${id}`).set('Authorization', `Bearer ${token}`).send(body);

describe('PATCH /applications/:id', () => {
  it('updates only the fields sent and refreshes updatedAt', async () => {
    const token = await registerAndLogin();
    const created = await create(token);

    const res = await patch(token, created.id, {
      position: 'Senior Dev',
      appliedAt: '2026-12-10',
      workMode: 'remote',
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.application.position, 'Senior Dev');
    assert.equal(res.body.application.appliedAt, '2026-12-10');
    assert.equal(res.body.application.workMode, 'remote');
    assert.equal(res.body.application.company, 'Acme');
    assert.equal(res.body.application.platform, 'LinkedIn');
    assert.ok(new Date(res.body.application.updatedAt) > new Date(created.updatedAt));
  });

  it('clears an optional field with null', async () => {
    const token = await registerAndLogin();
    const created = await create(token);

    const res = await patch(token, created.id, { platform: null });

    assert.equal(res.status, 200);
    assert.equal(res.body.application.platform, null);
  });

  it('does not change the status', async () => {
    const token = await registerAndLogin();
    const created = await create(token);

    const onlyStatus = await patch(token, created.id, { status: 'offer' });
    const withStatus = await patch(token, created.id, { company: 'Acme Inc', status: 'offer' });

    assert.equal(onlyStatus.status, 400);
    assert.equal(withStatus.status, 200);
    assert.equal(withStatus.body.application.status, 'saved');
  });

  it('returns 400 for an empty body or an invalid value', async () => {
    const token = await registerAndLogin();
    const created = await create(token);

    assert.equal((await patch(token, created.id, {})).status, 400);
    assert.equal((await patch(token, created.id, { company: '' })).status, 400);
    assert.equal((await patch(token, created.id, { appliedAt: '2026-02-30' })).status, 400);
  });

  it('returns 404 for a missing id and for another user application, without changing it', async () => {
    const owner = await registerAndLogin();
    const stranger = await registerAndLogin();
    const created = await create(owner);

    const missing = await patch(owner, '999999999999', { company: 'X' });
    const foreign = await patch(stranger, created.id, { company: 'Hijacked' });

    assert.equal(missing.status, 404);
    assert.equal(foreign.status, 404);
    const check = await request(app)
      .get(`/applications/${created.id}`)
      .set('Authorization', `Bearer ${owner}`);
    assert.equal(check.body.application.company, 'Acme');
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).patch('/applications/1').send({ company: 'X' });

    assert.equal(res.status, 401);
  });
});
