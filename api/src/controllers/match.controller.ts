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
    // The demo account never reaches the model, so visitors cannot spend money.
    const answer = req.isDemo ? service.findStored : service.analyze;
    const { analysis, cached } = await answer(currentUserId(req), req.params.id, req.body.resumeId);
    // 201 only when a new analysis was created; a cached one already existed.
    res.status(cached ? 200 : 201).json({ analysis, cached });
  };

  const list: RequestHandler<{ id: string }> = async (req, res) => {
    const items = await service.list(currentUserId(req), req.params.id);
    res.status(200).json({ items });
  };

  const usage: RequestHandler = async (req, res) => {
    res.status(200).json(await service.usage(currentUserId(req)));
  };

  return { analyze, list, usage };
};
