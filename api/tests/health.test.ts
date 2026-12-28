import './setup.ts';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.ts';

describe('GET /health', () => {
  it('returns 200 and reports the database as ok', async () => {
    const res = await request(app).get('/health');

    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'ok');
    assert.equal(res.body.database, 'ok');
  });

  it('reports AI as not configured when there is no API key, without failing the check', async () => {
    const res = await request(app).get('/health');

    assert.equal(res.status, 200);
    assert.equal(res.body.ai, 'not_configured');
  });
});

describe('unknown routes', () => {
  it('returns 404 with a JSON error', async () => {
    const res = await request(app).get('/does-not-exist');

    assert.equal(res.status, 404);
    assert.equal(res.body.error.message, 'Route GET /does-not-exist not found');
  });

  it('answers the root URL with the API name and where to look next', async () => {
    const res = await request(app).get('/');

    assert.equal(res.status, 200);
    assert.equal(res.body.name, 'Alnitak API');
    assert.equal(res.body.web, 'https://alnitak-web.onrender.com');
    assert.equal(res.body.health, '/health');
  });
});
