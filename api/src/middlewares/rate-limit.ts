import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { HttpError } from '../utils/http-error.ts';

export type LimiterOptions = {
  limit?: number;
  windowMs?: number;
};

export const createLoginLimiter = ({
  limit = 10,
  windowMs = 15 * 60 * 1000,
}: LimiterOptions = {}): RequestHandler =>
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

// Every registration attempt counts, successful or not: creating accounts in bulk and probing
// which emails are taken (409) are both abuse. 5 per hour leaves room for a typo or two.
export const createRegisterLimiter = ({
  limit = 5,
  windowMs = 60 * 60 * 1000,
}: LimiterOptions = {}): RequestHandler =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (req, res, next) => {
      next(new HttpError(429, 'Too many registration attempts, try again later'));
    },
  });
