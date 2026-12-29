import type { ErrorRequestHandler } from 'express';
import { HttpError } from '../utils/http-error.ts';

// The user was deleted but their token has not expired yet, and they tried to create something.
const isDeletedUser = (err: { code?: unknown; constraint?: unknown }) =>
  err.code === '23503' && String(err.constraint).endsWith('_user_id_fkey');

export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof HttpError) {
    return res.status(err.status).json({
      error: { message: err.message, ...(err.details !== undefined && { details: err.details }) },
    });
  }

  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: { message: 'Malformed JSON body' } });
  }

  if (isDeletedUser(err)) {
    return res.status(401).json({ error: { message: 'Invalid or expired token' } });
  }

  // Express could not decode the URL, such as /applications/%ff.
  if (err instanceof URIError) {
    return res.status(400).json({ error: { message: 'Malformed URL' } });
  }

  if (err.expose && err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ error: { message: err.message } });
  }

  console.error(err);
  res.status(500).json({ error: { message: 'Internal server error' } });
};
