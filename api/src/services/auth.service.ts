import argon2 from 'argon2';
import type { User, UsersRepository } from '../repositories/users.repository.ts';
import type { RegisterInput } from '../schemas/auth.schemas.ts';
import { HttpError } from '../utils/http-error.ts';

export type AuthService = {
  register(input: RegisterInput): Promise<User>;
};

export const createAuthService = (users: UsersRepository): AuthService => ({
  async register({ email, password, name }) {
    const passwordHash = await argon2.hash(password);
    const user = await users.create({ email, passwordHash, name });

    if (!user) {
      throw new HttpError(409, 'Email already registered');
    }

    return user;
  },
});
