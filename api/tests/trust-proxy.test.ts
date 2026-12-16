// Each test file runs in its own process, so these settings only affect this file.
// Static imports run before any code in the file, so the config and the app are imported
// dynamically, after the variables are set: the config is read once, when it is first imported.
process.env.TRUST_PROXY = '1';
process.env.REGISTER_RATE_LIMIT = '1';

import { randomUUID } from 'node:crypto';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

await import('./setup.ts');
const { default: app } = await import('../src/app.ts');

const registerFrom = (ip: string) =>
  request(app)
    .post('/auth/register')
    .set('X-Forwarded-For', ip)
    .send({
      email: `user-${randomUUID()}@example.com`,
      password: 'correct-horse-battery',
      name: 'P',
    });

describe('behind a trusted proxy', () => {
  it('rate limits each client IP from X-Forwarded-For separately', async () => {
    assert.equal((await registerFrom('203.0.113.10')).status, 201);
    assert.equal((await registerFrom('203.0.113.10')).status, 429);

    assert.equal((await registerFrom('203.0.113.20')).status, 201);
  });

  it('does not reveal the framework in the X-Powered-By header', async () => {
    const res = await request(app).get('/health');

    assert.equal(res.headers['x-powered-by'], undefined);
  });
});
