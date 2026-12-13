import './setup.ts';
import { randomUUID } from 'node:crypto';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.ts';
import { pool } from '../src/db/pool.ts';

const uniqueEmail = () => `user-${randomUUID()}@example.com`;

const validUser = () => ({
  email: uniqueEmail(),
  password: 'correct-horse-battery',
  name: 'Joel',
});

describe('POST /auth/register', () => {
  it('creates a user and returns it without the password', async () => {
    const input = validUser();
    const res = await request(app).post('/auth/register').send(input);

    assert.equal(res.status, 201);
    assert.equal(res.body.user.email, input.email);
    assert.equal(res.body.user.name, 'Joel');
    assert.ok(res.body.user.id);
    assert.equal(res.body.user.password, undefined);
    assert.equal(res.body.user.passwordHash, undefined);
  });

  it('stores an argon2id hash, never the plain password', async () => {
    const input = validUser();
    await request(app).post('/auth/register').send(input);

    const { rows } = await pool.query('SELECT password_hash FROM users WHERE email = $1', [
      input.email,
    ]);

    assert.notEqual(rows[0].password_hash, input.password);
    assert.match(rows[0].password_hash, /^\$argon2id\$/);
  });

  it('normalizes the email to lowercase without spaces', async () => {
    const email = uniqueEmail();
    const res = await request(app)
      .post('/auth/register')
      .send({ ...validUser(), email: `  ${email.toUpperCase()} ` });

    assert.equal(res.status, 201);
    assert.equal(res.body.user.email, email);
  });

  it('returns 409 when the email is already registered, ignoring case', async () => {
    const input = validUser();
    await request(app).post('/auth/register').send(input);

    const res = await request(app)
      .post('/auth/register')
      .send({ ...input, email: input.email.toUpperCase() });

    assert.equal(res.status, 409);
    assert.equal(res.body.error.message, 'Email already registered');
  });

  it('returns 400 with field errors for invalid input', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ email: 'not-an-email', password: 'short', name: '' });

    assert.equal(res.status, 400);
    assert.ok(res.body.error.details.email);
    assert.ok(res.body.error.details.password);
    assert.ok(res.body.error.details.name);
  });
});
