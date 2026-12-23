import type { Request, RequestHandler } from 'express';
import { HttpError } from '../utils/http-error.ts';
import { verifyAccessToken } from '../utils/tokens.ts';

const READ_METHODS = new Set(['GET', 'HEAD']);

const authenticate = (req: Request) => {
  const [scheme, token] = req.headers.authorization?.split(' ') ?? [];

  if (scheme !== 'Bearer' || !token) {
    throw new HttpError(401, 'Missing or malformed Authorization header');
  }

  const claims = verifyAccessToken(token);

  if (!claims) {
    throw new HttpError(401, 'Invalid or expired token');
  }

  req.userId = claims.userId;
  req.isDemo = claims.demo;
};

// The demo account is read-only here, in the middleware every protected route already uses,
// so a new write route is closed to it by default.
export const requireAuth: RequestHandler = (req, res, next) => {
  authenticate(req);

  if (req.isDemo && !READ_METHODS.has(req.method)) {
    throw new HttpError(403, 'The demo account is read-only');
  }

  next();
};

// For a route that is not a GET but has its own read-only behavior for the demo account.
// Its handler must check req.isDemo.
export const requireAuthDemoAware: RequestHandler = (req, res, next) => {
  authenticate(req);
  next();
};
