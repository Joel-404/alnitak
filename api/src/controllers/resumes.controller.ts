import type { Request, RequestHandler } from 'express';
import type { ResumesService } from '../services/resumes.service.ts';
import { HttpError } from '../utils/http-error.ts';

const currentUserId = (req: Request) => {
  // requireAuth sets req.userId; this guards against a route that forgets the middleware.
  if (!req.userId) {
    throw new HttpError(401, 'Missing or malformed Authorization header');
  }
  return req.userId;
};

export const createResumesController = (service: ResumesService) => {
  const create: RequestHandler = async (req, res) => {
    const resume = await service.create(currentUserId(req), req.body);
    res.status(201).json({ resume });
  };

  const list: RequestHandler = async (req, res) => {
    const items = await service.list(currentUserId(req));
    res.status(200).json({ items });
  };

  const getById: RequestHandler<{ id: string }> = async (req, res) => {
    const resume = await service.findById(currentUserId(req), req.params.id);
    res.status(200).json({ resume });
  };

  const update: RequestHandler<{ id: string }> = async (req, res) => {
    const resume = await service.update(currentUserId(req), req.params.id, req.body);
    res.status(200).json({ resume });
  };

  const remove: RequestHandler<{ id: string }> = async (req, res) => {
    await service.remove(currentUserId(req), req.params.id);
    res.status(204).end();
  };

  return { create, list, getById, update, remove };
};
