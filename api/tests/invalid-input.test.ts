import './setup.ts';
import { randomUUID } from 'node:crypto';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.ts';
import { registerAndLogin, TEST_PASSWORD } from './helpers.ts';

const create = (token: string, body: object) =>
  request(app)
    .post('/applications')
    .set('Authorization', `Bearer ${token}`)
    .send({ company: 'Acme', position: 'Backend', ...body });

describe('unusual input never reaches PostgreSQL as an error', () => {
  it('removes NUL characters from any text', async () => {
    const { token } = await registerAndLogin();

    const application = await create(token, { company: 'Ac\0me', jobDescription: 'a\0b' });
    const user = await request(app)
      .post('/auth/register')
      .send({ email: `${randomUUID()}@example.com`, password: TEST_PASSWORD, name: 'Jo\0el' });

    assert.equal(application.status, 201);
    assert.equal(application.body.application.company, 'Acme');
    assert.equal(application.body.application.jobDescription, 'ab');
    assert.equal(user.body.user.name, 'Joel');
  });

  it('rejects a text that is only NUL characters as empty', async () => {
    const { token } = await registerAndLogin();

    assert.equal((await create(token, { company: '\0\0' })).status, 400);
  });

  it('rejects dates out of range', async () => {
    const { token } = await registerAndLogin();

    for (const appliedAt of ['0000-01-01', '1969-12-31', '2101-01-01', '2026-02-30']) {
      assert.equal((await create(token, { appliedAt })).status, 400, appliedAt);
    }
    assert.equal((await create(token, { appliedAt: '2026-12-28' })).status, 201);
  });

  it('answers 400 for a URL that cannot be decoded', async () => {
    const { token } = await registerAndLogin();

    const res = await request(app).get('/applications/%ff').set('Authorization', `Bearer ${token}`);

    assert.equal(res.status, 400);
    assert.equal(res.body.error.message, 'Malformed URL');
  });
});
