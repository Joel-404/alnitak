// The config is read once, on first import, so the variable is set before importing the app.
process.env.WEB_ORIGINS = 'https://web.example.com, http://localhost:4173';

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

await import('./setup.ts');
const { default: app } = await import('../src/app.ts');

const ALLOWED = 'https://web.example.com';

describe('CORS', () => {
  it('answers the preflight of an allowed origin, including PATCH and Authorization', async () => {
    const res = await request(app)
      .options('/applications/1')
      .set('Origin', ALLOWED)
      .set('Access-Control-Request-Method', 'PATCH')
      .set('Access-Control-Request-Headers', 'authorization,content-type');

    assert.equal(res.status, 204);
    assert.equal(res.headers['access-control-allow-origin'], ALLOWED);
    assert.match(res.headers['access-control-allow-methods'], /PATCH/);
    assert.match(res.headers['access-control-allow-headers'], /authorization/);
  });

  it('accepts every origin in the list', async () => {
    const res = await request(app).get('/').set('Origin', 'http://localhost:4173');

    assert.equal(res.headers['access-control-allow-origin'], 'http://localhost:4173');
  });

  it('lets an allowed origin read error responses', async () => {
    const res = await request(app).get('/applications').set('Origin', ALLOWED);

    assert.equal(res.status, 401);
    assert.equal(res.headers['access-control-allow-origin'], ALLOWED);
  });

  it('does not allow other origins', async () => {
    for (const origin of ['https://evil.example.com', 'https://web.example.com.evil.com']) {
      const res = await request(app).get('/').set('Origin', origin);

      assert.equal(res.headers['access-control-allow-origin'], undefined);
    }
  });
});
