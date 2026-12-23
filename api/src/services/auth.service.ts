import argon2 from 'argon2';
import type { User, UsersRepository } from '../repositories/users.repository.ts';
import type { LoginInput, RegisterInput } from '../schemas/auth.schemas.ts';
import { HttpError } from '../utils/http-error.ts';
import { ACCESS_TOKEN_TTL_SECONDS, createAccessToken } from '../utils/tokens.ts';

export type LoginResult = {
  token: string;
  tokenType: 'Bearer';
  expiresIn: number;
  user: User;
};

export type AuthService = {
  register(input: RegisterInput): Promise<User>;
  login(input: LoginInput): Promise<LoginResult>;
  demo(): Promise<LoginResult>;
  getCurrentUser(userId: string): Promise<User>;
};

const dummyHashPromise = argon2.hash('timing-equalizer-password');

const invalidCredentials = () => new HttpError(401, 'Invalid email or password');

export const createAuthService = (users: UsersRepository): AuthService => ({
  async register({ email, password, name }) {
    const passwordHash = await argon2.hash(password);
    const user = await users.create({ email, passwordHash, name });

    if (!user) {
      throw new HttpError(409, 'Email already registered');
    }

    return user;
  },

  async login({ email, password }) {
    const credentials = await users.findCredentialsByEmail(email);

    if (!credentials) {
      await argon2.verify(await dummyHashPromise, password);
      throw invalidCredentials();
    }

    const valid = await argon2.verify(credentials.passwordHash, password);

    if (!valid) {
      throw invalidCredentials();
    }

    return {
      token: createAccessToken(credentials.user.id),
      tokenType: 'Bearer',
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      user: credentials.user,
    };
  },

  async demo() {
    const user = await users.findDemo();

    if (!user) {
      throw new HttpError(503, 'The demo is not available right now');
    }

    return {
      token: createAccessToken(user.id, { demo: true }),
      tokenType: 'Bearer',
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      user,
    };
  },

  async getCurrentUser(userId) {
    const user = await users.findById(userId);

    if (!user) {
      throw new HttpError(401, 'Invalid or expired token');
    }

    return user;
  },
});
