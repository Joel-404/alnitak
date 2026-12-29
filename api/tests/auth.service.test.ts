import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { NewUser, User, UsersRepository } from '../src/repositories/users.repository.ts';
import { createAuthService } from '../src/services/auth.service.ts';
import { HttpError } from '../src/utils/http-error.ts';

const createFakeUsersRepository = () => {
  const saved: (NewUser & { id: string; createdAt: Date })[] = [];

  const toUser = (row: (typeof saved)[number]): User => ({
    id: row.id,
    email: row.email,
    name: row.name,
    createdAt: row.createdAt,
  });

  const repository: UsersRepository = {
    async create(data) {
      if (saved.some((user) => user.email === data.email)) {
        return null;
      }
      const row = { ...data, id: String(saved.length + 1), createdAt: new Date() };
      saved.push(row);
      return toUser(row);
    },

    async findCredentialsByEmail(email) {
      const row = saved.find((user) => user.email === email);
      return row ? { user: toUser(row), passwordHash: row.passwordHash } : null;
    },

    async findById(id) {
      const row = saved.find((user) => user.id === id);
      return row ? toUser(row) : null;
    },

    async findDemo() {
      return null;
    },

    async findPasswordHash(id) {
      return saved.find((user) => user.id === id)?.passwordHash ?? null;
    },

    async delete(id) {
      const index = saved.findIndex((user) => user.id === id);
      if (index < 0) {
        return false;
      }
      saved.splice(index, 1);
      return true;
    },
  };

  return { repository, saved };
};

const input = { email: 'a@b.co', password: 'correct-horse-battery', name: 'A' };

const assertHttpError = (status: number) => (err: unknown) => {
  assert.ok(err instanceof HttpError);
  assert.equal(err.status, status);
  return true;
};

describe('authService.register', () => {
  it('hashes the password before saving it', async () => {
    const { repository, saved } = createFakeUsersRepository();
    const auth = createAuthService(repository);

    await auth.register(input);

    assert.notEqual(saved[0].passwordHash, input.password);
    assert.match(saved[0].passwordHash, /^\$argon2id\$/);
  });

  it('throws a 409 HttpError when the repository reports a duplicate', async () => {
    const { repository } = createFakeUsersRepository();
    const auth = createAuthService(repository);

    await auth.register(input);

    await assert.rejects(auth.register(input), assertHttpError(409));
  });
});

describe('authService.login', () => {
  it('returns a token and the user for valid credentials', async () => {
    const { repository } = createFakeUsersRepository();
    const auth = createAuthService(repository);
    await auth.register(input);

    const result = await auth.login({ email: input.email, password: input.password });

    assert.equal(result.tokenType, 'Bearer');
    assert.equal(result.user.email, input.email);
    assert.ok(result.token.split('.').length === 3);
  });

  it('throws 401 for a wrong password', async () => {
    const { repository } = createFakeUsersRepository();
    const auth = createAuthService(repository);
    await auth.register(input);

    await assert.rejects(
      auth.login({ email: input.email, password: 'wrong-password' }),
      assertHttpError(401),
    );
  });

  it('throws 401 for an unknown email', async () => {
    const { repository } = createFakeUsersRepository();
    const auth = createAuthService(repository);

    await assert.rejects(
      auth.login({ email: 'nobody@b.co', password: input.password }),
      assertHttpError(401),
    );
  });
});
