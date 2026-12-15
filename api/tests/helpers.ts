import { randomUUID } from 'node:crypto';
import request from 'supertest';
import app from '../src/app.ts';

export const TEST_PASSWORD = 'correct-horse-battery';

// Registers a new user with a unique email and logs in.
// Unique data per test keeps parallel test files from interfering with each other.
export const registerAndLogin = async () => {
  const email = `user-${randomUUID()}@example.com`;
  await request(app).post('/auth/register').send({ email, password: TEST_PASSWORD, name: 'Joel' });
  const res = await request(app).post('/auth/login').send({ email, password: TEST_PASSWORD });
  return { email, token: res.body.token as string, userId: res.body.user.id as string };
};
