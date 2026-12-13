import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { NewUser, User, UsersRepository } from '../src/repositories/users.repository.ts';
import { createAuthService } from '../src/services/auth.service.ts';
import { HttpError } from '../src/utils/http-error.ts';

const createFakeUsersRepository = () => {
  const saved: NewUser[] = [];

  const repository: UsersRepository = {
    async create(data) {
      if (saved.some((user) => user.email === data.email)) {
        return null;
      }
      saved.push(data);
      const user: User = {
        id: String(saved.length),
        email: data.email,
        name: data.name,
        createdAt: new Date(),
      };
      return user;
    },
  };

  return { repository, saved };
};

describe('authService.register', () => {
  it('hashes the password before saving it', async () => {
    const { repository, saved } = createFakeUsersRepository();
    const auth = createAuthService(repository);

    await auth.register({ email: 'a@b.co', password: 'correct-horse-battery', name: 'A' });

    assert.notEqual(saved[0].passwordHash, 'correct-horse-battery');
    assert.match(saved[0].passwordHash, /^\$argon2id\$/);
  });

  it('throws a 409 HttpError when the repository reports a duplicate', async () => {
    const { repository } = createFakeUsersRepository();
    const auth = createAuthService(repository);
    const input = { email: 'a@b.co', password: 'correct-horse-battery', name: 'A' };

    await auth.register(input);

    await assert.rejects(auth.register(input), (err) => {
      assert.ok(err instanceof HttpError);
      assert.equal(err.status, 409);
      return true;
    });
  });
});
