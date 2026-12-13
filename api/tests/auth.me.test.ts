import './setup.ts';
import { randomUUID } from 'node:crypto';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.ts';
import { env } from '../src/config/env.ts';

const password = 'correct-horse-battery';

const registerAndLogin = async () => {
  const email = `user-${randomUUID()}@example.com`;
  await request(app).post('/auth/register').send({ email, password, name: 'Joel' });
  const res = await request(app).post('/auth/login').send({ email, password });
  return { email, token: res.body.token as string, id: res.body.user.id as string };
};

const base64url = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');

describe('GET /auth/me', () => {
  it('returns the authenticated user for a valid token', async () => {
    const { email, token, id } = await registerAndLogin();

    const res = await request(app).get('/auth/me').set('Authorization', `Bearer ${token}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.user.id, id);
    assert.equal(res.body.user.email, email);
    assert.equal(res.body.user.passwordHash, undefined);
  });

  it('returns 401 without an Authorization header', async () => {
    const res = await request(app).get('/auth/me');

    assert.equal(res.status, 401);
    assert.equal(res.body.error.message, 'Missing or malformed Authorization header');
  });

  it('returns 401 for a scheme other than Bearer', async () => {
    const { token } = await registerAndLogin();

    const res = await request(app).get('/auth/me').set('Authorization', `Basic ${token}`);

    assert.equal(res.status, 401);
  });

  it('returns 401 for a token with a modified payload', async () => {
    const { token } = await registerAndLogin();
    const [header, , signature] = token.split('.');
    const forged = `${header}.${base64url({ sub: '1' })}.${signature}`;

    const res = await request(app).get('/auth/me').set('Authorization', `Bearer ${forged}`);

    assert.equal(res.status, 401);
    assert.equal(res.body.error.message, 'Invalid or expired token');
  });

  it('returns 401 for a token signed with a different key', async () => {
    const { id } = await registerAndLogin();
    const token = jwt.sign({}, 'a-different-signing-key-of-32-chars-long', { subject: id });

    const res = await request(app).get('/auth/me').set('Authorization', `Bearer ${token}`);

    assert.equal(res.status, 401);
  });

  it('returns 401 for an expired token', async () => {
    const { id } = await registerAndLogin();
    const token = jwt.sign({ exp: Math.floor(Date.now() / 1000) - 60 }, env.jwtSecret, {
      subject: id,
    });

    const res = await request(app).get('/auth/me').set('Authorization', `Bearer ${token}`);

    assert.equal(res.status, 401);
  });

  it('returns 401 for an unsigned token with alg "none"', async () => {
    const { id } = await registerAndLogin();
    const token = `${base64url({ alg: 'none', typ: 'JWT' })}.${base64url({ sub: id })}.`;

    const res = await request(app).get('/auth/me').set('Authorization', `Bearer ${token}`);

    assert.equal(res.status, 401);
  });

  it('returns 401 when the user in a valid token no longer exists', async () => {
    const token = jwt.sign({}, env.jwtSecret, { subject: '999999999', algorithm: 'HS256' });

    const res = await request(app).get('/auth/me').set('Authorization', `Bearer ${token}`);

    assert.equal(res.status, 401);
  });
});
