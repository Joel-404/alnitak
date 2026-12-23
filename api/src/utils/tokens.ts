import jwt from 'jsonwebtoken';
import { env } from '../config/env.ts';

export const ACCESS_TOKEN_TTL_SECONDS = 60 * 60;

export type AccessTokenClaims = {
  userId: string;
  // Signed into the token, so requireAuth can refuse writes without a database query.
  demo: boolean;
};

export const createAccessToken = (userId: string, { demo = false } = {}): string =>
  jwt.sign(demo ? { demo: true } : {}, env.jwtSecret, {
    algorithm: 'HS256',
    subject: userId,
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
  });

export const verifyAccessToken = (token: string): AccessTokenClaims | null => {
  try {
    const payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });

    if (typeof payload === 'string' || typeof payload.sub !== 'string') {
      return null;
    }

    return { userId: payload.sub, demo: payload.demo === true };
  } catch {
    return null;
  }
};
