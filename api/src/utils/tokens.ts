import jwt from 'jsonwebtoken';
import { env } from '../config/env.ts';

export const ACCESS_TOKEN_TTL_SECONDS = 60 * 60;

export const createAccessToken = (userId: string): string =>
  jwt.sign({}, env.jwtSecret, {
    algorithm: 'HS256',
    subject: userId,
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
  });

export const verifyAccessToken = (token: string): string | null => {
  try {
    const payload = jwt.verify(token, env.jwtSecret, { algorithms: ['HS256'] });

    if (typeof payload === 'string' || typeof payload.sub !== 'string') {
      return null;
    }

    return payload.sub;
  } catch {
    return null;
  }
};
