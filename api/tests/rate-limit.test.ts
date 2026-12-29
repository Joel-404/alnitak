import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import request from 'supertest';
import { errorHandler } from '../src/middlewares/error-handler.ts';
import { createLoginLimiter, createRegisterLimiter } from '../src/middlewares/rate-limit.ts';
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
  async demo() {
    return { token: 'demo-token', tokenType: 'Bearer', expiresIn: 3600, user };
  },
  async deleteAccount() {},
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
    assert.equal(res.body.error.message, 'Too many failed password attempts, try again later');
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

const buildRegisterApp = (limit: number) => {
  const app = express();
  app.use(express.json());
  app.use(
    '/auth',
    createAuthRouter(fakeAuth, { registerLimiter: createRegisterLimiter({ limit }) }),
  );
  app.use(errorHandler);
  return app;
};

const register = (app: express.Express, body: object) =>
  request(app).post('/auth/register').send(body);

const validBody = (n: number) => ({
  email: `user${n}@example.com`,
  password: 'correct-horse-battery',
  name: 'A',
});

describe('register rate limiting', () => {
  it('returns 429 once the limit is reached, even for a valid request', async () => {
    const app = buildRegisterApp(2);

    assert.equal((await register(app, validBody(1))).status, 201);
    assert.equal((await register(app, validBody(2))).status, 201);

    const res = await register(app, validBody(3));

    assert.equal(res.status, 429);
    assert.equal(res.body.error.message, 'Too many registration attempts, try again later');
  });

  it('counts failed attempts too', async () => {
    const app = buildRegisterApp(2);

    assert.equal((await register(app, {})).status, 400);
    assert.equal((await register(app, {})).status, 400);

    assert.equal((await register(app, validBody(1))).status, 429);
  });

  it('does not share its counter with the login limiter', async () => {
    const app = express();
    app.use(express.json());
    app.use(
      '/auth',
      createAuthRouter(fakeAuth, {
        loginLimiter: createLoginLimiter({ limit: 1 }),
        registerLimiter: createRegisterLimiter({ limit: 1 }),
      }),
    );
    app.use(errorHandler);

    await register(app, validBody(1));

    assert.equal((await login(app, 'wrong-1')).status, 401);
  });

  it('sends standard RateLimit headers', async () => {
    const app = buildRegisterApp(2);

    const res = await register(app, validBody(1));

    assert.ok(res.headers['ratelimit-policy']);
    assert.ok(res.headers['ratelimit']);
  });
});
