import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { HttpError } from '../utils/http-error.ts';

export type LoginLimiterOptions = {
  limit?: number;
  windowMs?: number;
};

export const createLoginLimiter = ({
  limit = 10,
  windowMs = 15 * 60 * 1000,
}: LoginLimiterOptions = {}): RequestHandler =>
  rateLimit({
    windowMs,
    limit,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res, next) => {
      next(new HttpError(429, 'Too many failed login attempts, try again later'));
    },
  });
