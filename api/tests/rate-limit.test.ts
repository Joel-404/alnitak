import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import { errorHandler } from '../src/middlewares/error-handler.ts';
import { createLoginLimiter } from '../src/middlewares/rate-limit.ts';
import { createAuthRouter } from '../src/routes/auth.routes.ts';
import type { AuthService } from '../src/services/auth.service.ts';
import { HttpError } from '../src/utils/http-error.ts';

const user = { id: '1', email: 'a@b.co', name: 'A', createdAt: new Date() };

const fakeAuth: AuthService = {
  async register() {
    return user;
  },
  async login({ password }) {
    if (password !== 'correct-password') {
      throw new HttpError(401, 'Invalid email or password');
    }
    return { token: 'token', tokenType: 'Bearer', expiresIn: 3600, user };
  },
  async getCurrentUser() {
    return user;
  },
};

const buildApp = (limit: number) => {
  const app = express();
  app.use(express.json());
  app.use('/auth', createAuthRouter(fakeAuth, { loginLimiter: createLoginLimiter({ limit }) }));
  app.use(errorHandler);
  return app;
};

const login = (app: express.Express, password: string) =>
  request(app).post('/auth/login').send({ email: 'a@b.co', password });

describe('login rate limiting', () => {
  it('returns 429 after too many failed attempts', async () => {
    const app = buildApp(2);

    assert.equal((await login(app, 'wrong-1')).status, 401);
    assert.equal((await login(app, 'wrong-2')).status, 401);

    const res = await login(app, 'wrong-3');

    assert.equal(res.status, 429);
    assert.equal(res.body.error.message, 'Too many failed login attempts, try again later');
  });

  it('blocks even the correct password once the limit is reached', async () => {
    const app = buildApp(1);

    await login(app, 'wrong-1');
    const res = await login(app, 'correct-password');

    assert.equal(res.status, 429);
  });

  it('does not count successful logins', async () => {
    const app = buildApp(2);

    for (let i = 0; i < 5; i++) {
      assert.equal((await login(app, 'correct-password')).status, 200);
    }

    assert.equal((await login(app, 'wrong-1')).status, 401);
  });

  it('sends standard RateLimit headers', async () => {
    const app = buildApp(2);

    const res = await login(app, 'wrong-1');

    assert.ok(res.headers['ratelimit-policy']);
    assert.ok(res.headers['ratelimit']);
  });
});
