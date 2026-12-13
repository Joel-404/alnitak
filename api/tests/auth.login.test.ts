import './setup.ts';
import { randomUUID } from 'node:crypto';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import app from '../src/app.ts';
import { env } from '../src/config/env.ts';

const password = 'correct-horse-battery';

const registerUser = async () => {
  const email = `user-${randomUUID()}@example.com`;
  const res = await request(app).post('/auth/register').send({ email, password, name: 'Joel' });
  return { email, id: res.body.user.id as string };
};

describe('POST /auth/login', () => {
  it('returns a signed JWT whose subject is the user id', async () => {
    const { email, id } = await registerUser();

    const res = await request(app).post('/auth/login').send({ email, password });

    assert.equal(res.status, 200);
    assert.equal(res.body.tokenType, 'Bearer');
    assert.equal(res.body.expiresIn, 3600);
    assert.equal(res.body.user.id, id);
    assert.equal(res.body.user.passwordHash, undefined);

    const payload = jwt.verify(res.body.token, env.jwtSecret, { algorithms: ['HS256'] });
    assert.equal(typeof payload, 'object');
    assert.equal((payload as jwt.JwtPayload).sub, id);
  });

  it('accepts the email in any letter case', async () => {
    const { email } = await registerUser();

    const res = await request(app)
      .post('/auth/login')
      .send({ email: email.toUpperCase(), password });

    assert.equal(res.status, 200);
  });

  it('returns 401 for a wrong password', async () => {
    const { email } = await registerUser();

    const res = await request(app).post('/auth/login').send({ email, password: 'wrong-password' });

    assert.equal(res.status, 401);
    assert.equal(res.body.error.message, 'Invalid email or password');
  });

  it('returns the same 401 for an email that is not registered', async () => {
    const res = await request(app)
      .post('/auth/login')
      .send({ email: `nobody-${randomUUID()}@example.com`, password });

    assert.equal(res.status, 401);
    assert.equal(res.body.error.message, 'Invalid email or password');
  });

  it('returns 400 when fields are missing', async () => {
    const res = await request(app).post('/auth/login').send({});

    assert.equal(res.status, 400);
    assert.ok(res.body.error.details.email);
    assert.ok(res.body.error.details.password);
  });
});
