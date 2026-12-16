import type { Request, RequestHandler } from 'express';
import type { MatchService } from '../services/match.service.ts';
import { HttpError } from '../utils/http-error.ts';

const currentUserId = (req: Request) => {
  // requireAuth sets req.userId; this guards against a route that forgets the middleware.
  if (!req.userId) {
    throw new HttpError(401, 'Missing or malformed Authorization header');
  }
  return req.userId;
};

export const createMatchController = (service: MatchService) => {
  const analyze: RequestHandler<{ id: string }> = async (req, res) => {
    const analysis = await service.analyze(currentUserId(req), req.params.id, req.body.resumeId);
    res.status(201).json({ analysis });
  };

  const list: RequestHandler<{ id: string }> = async (req, res) => {
    const items = await service.list(currentUserId(req), req.params.id);
    res.status(200).json({ items });
  };

  return { analyze, list };
};
