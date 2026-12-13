import type { RequestHandler } from 'express';
import { HttpError } from '../utils/http-error.ts';
import { verifyAccessToken } from '../utils/tokens.ts';

export const requireAuth: RequestHandler = (req, res, next) => {
  const [scheme, token] = req.headers.authorization?.split(' ') ?? [];

  if (scheme !== 'Bearer' || !token) {
    throw new HttpError(401, 'Missing or malformed Authorization header');
  }

  const userId = verifyAccessToken(token);

  if (!userId) {
    throw new HttpError(401, 'Invalid or expired token');
  }

  req.userId = userId;
  next();
};
