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

const create = async (token: string, company: string, status = 'saved') => {
  const res = await request(app)
    .post('/applications')
    .set('Authorization', `Bearer ${token}`)
    .send({ company, position: 'Dev', status });
  assert.equal(res.status, 201);
  return res.body.application.id as string;
};

const list = (token: string, query = '') =>
  request(app).get(`/applications${query}`).set('Authorization', `Bearer ${token}`);

describe('GET /applications', () => {
  it('returns the user applications newest first with the total and the page used', async () => {
    const token = await registerAndLogin();
    const first = await create(token, 'A');
    const second = await create(token, 'B');

    const res = await list(token);

    assert.equal(res.status, 200);
    assert.deepEqual(
      res.body.items.map((a: { id: string }) => a.id),
      [second, first],
    );
    assert.equal(res.body.total, 2);
    assert.equal(res.body.limit, 20);
    assert.equal(res.body.offset, 0);
  });

  it('filters by status', async () => {
    const token = await registerAndLogin();
    await create(token, 'A', 'saved');
    const applied = await create(token, 'B', 'applied');

    const res = await list(token, '?status=applied');

    assert.equal(res.status, 200);
    assert.deepEqual(
      res.body.items.map((a: { id: string }) => a.id),
      [applied],
    );
    assert.equal(res.body.total, 1);
  });

  it('paginates with limit and offset', async () => {
    const token = await registerAndLogin();
    const ids = [];
    for (const company of ['A', 'B', 'C']) {
      ids.push(await create(token, company));
    }

    const res = await list(token, '?limit=1&offset=1');

    assert.equal(res.status, 200);
    assert.deepEqual(
      res.body.items.map((a: { id: string }) => a.id),
      [ids[1]],
    );
    assert.equal(res.body.total, 3);
    assert.equal(res.body.limit, 1);
    assert.equal(res.body.offset, 1);
  });

  it('never includes another user applications', async () => {
    const owner = await registerAndLogin();
    const stranger = await registerAndLogin();
    await create(owner, 'Secret Corp');

    const res = await list(stranger);

    assert.equal(res.status, 200);
    assert.deepEqual(res.body.items, []);
    assert.equal(res.body.total, 0);
  });

  it('returns 400 for invalid query parameters', async () => {
    const token = await registerAndLogin();

    for (const query of [
      '?limit=101',
      '?limit=0',
      '?offset=-1',
      '?status=ghosted',
      '?status=saved&status=applied',
    ]) {
      const res = await list(token, query);
      assert.equal(res.status, 400, query);
    }
  });

  it('returns 401 without a token', async () => {
    const res = await request(app).get('/applications');

    assert.equal(res.status, 401);
  });
});
