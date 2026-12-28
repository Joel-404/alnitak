import './setup.ts';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createApp } from '../src/app.ts';
import { pool } from '../src/db/pool.ts';
import { registerAndLogin } from './helpers.ts';

const app = createApp({ llm: null });

describe('security headers', () => {
  it('are sent with every answer, also with errors', async () => {
    for (const res of [await request(app).get('/'), await request(app).get('/applications')]) {
      assert.equal(res.headers['x-content-type-options'], 'nosniff');
      assert.equal(res.headers['cache-control'], 'no-store');
      assert.match(res.headers['content-security-policy'], /default-src 'self'/);
      assert.match(res.headers['strict-transport-security'], /max-age/);
      assert.equal(res.headers['x-powered-by'], undefined);
    }
  });
});

describe('request limit', () => {
  it('answers 429 to a client that sends too many requests, but never on /health', async () => {
    const limited = createApp({ llm: null, requestLimit: 3 });
    for (let i = 0; i < 3; i += 1) {
      assert.equal((await request(limited).get('/')).status, 200);
    }

    assert.equal((await request(limited).get('/')).status, 429);
    assert.equal((await request(limited).get('/health')).status, 200);
  });
});

describe('storage limits', () => {
  it('stops an account at 500 applications', async () => {
    const { token, userId } = await registerAndLogin();
    const auth = { Authorization: `Bearer ${token}` };
    const body = { company: 'Acme', position: 'Backend' };
    await pool.query(
      `INSERT INTO applications (user_id, company, position)
       SELECT $1, 'Acme', 'Backend' FROM generate_series(1, 499)`,
      [userId],
    );

    assert.equal((await request(app).post('/applications').set(auth).send(body)).status, 201);
    const res = await request(app).post('/applications').set(auth).send(body);

    assert.equal(res.status, 409);
    assert.equal(res.body.error.message, 'You can keep up to 500 applications');
  });

  it('stops an account at 20 CVs, and lets it add one after deleting another', async () => {
    const { token } = await registerAndLogin();
    const auth = { Authorization: `Bearer ${token}` };
    const add = () => request(app).post('/resumes').set(auth).send({ title: 'CV', content: 'x' });
    const first = await add();
    for (let i = 1; i < 20; i += 1) {
      await add();
    }

    assert.equal((await add()).status, 409);
    await request(app).delete(`/resumes/${first.body.resume.id}`).set(auth);
    assert.equal((await add()).status, 201);
  });
});
