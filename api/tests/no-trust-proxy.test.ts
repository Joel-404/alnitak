// Each test file runs in its own process, so these settings only affect this file.
// Static imports run before any code in the file, so the config and the app are imported
// dynamically, after the variables are set: the config is read once, when it is first imported.
process.env.TRUST_PROXY = '0';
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

describe('without a trusted proxy', () => {
  it('ignores X-Forwarded-For, so a client cannot dodge the limit by faking it', async () => {
    assert.equal((await registerFrom('203.0.113.30')).status, 201);

    assert.equal((await registerFrom('203.0.113.40')).status, 429);
  });
});
