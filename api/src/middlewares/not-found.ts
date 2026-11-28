import type { RequestHandler } from 'express';
import { HttpError } from '../utils/http-error.ts';

export const notFound: RequestHandler = (req, res, next) => {
  next(new HttpError(404, `Route ${req.method} ${req.originalUrl} not found`));
};
