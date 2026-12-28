import type { Request, RequestHandler } from 'express';
import { z } from 'zod';
import { listApplicationsQuerySchema } from '../schemas/applications.schemas.ts';
import type { ApplicationsService } from '../services/applications.service.ts';
import { HttpError } from '../utils/http-error.ts';

const currentUserId = (req: Request) => {
  // requireAuth sets req.userId; this guards against a route that forgets the middleware.
  if (!req.userId) {
    throw new HttpError(401, 'Missing or malformed Authorization header');
  }
  return req.userId;
};

// In Express 5 req.query is a read-only getter, so the parsed query cannot be written back
// by a middleware the way validateBody does with req.body. It is parsed here instead.
const parseListQuery = (req: Request) => {
  const result = listApplicationsQuerySchema.safeParse(req.query);

  if (!result.success) {
    throw new HttpError(400, 'Invalid query parameters', z.flattenError(result.error).fieldErrors);
  }

  return result.data;
};

export const createApplicationsController = (service: ApplicationsService) => {
  const create: RequestHandler = async (req, res) => {
    const application = await service.create(currentUserId(req), req.body);
    res.status(201).json({ application });
  };

  const list: RequestHandler = async (req, res) => {
    const query = parseListQuery(req);
    const page = await service.list(currentUserId(req), query);
    res.status(200).json({ ...page, limit: query.limit, offset: query.offset });
  };

  const listJourneys: RequestHandler = async (req, res) => {
    res.status(200).json({ items: await service.listJourneys(currentUserId(req)) });
  };

  // validateParams already checked that req.params.id is a well-formed id.
  const getById: RequestHandler<{ id: string }> = async (req, res) => {
    const application = await service.findById(currentUserId(req), req.params.id);
    res.status(200).json({ application });
  };

  const update: RequestHandler<{ id: string }> = async (req, res) => {
    const application = await service.update(currentUserId(req), req.params.id, req.body);
    res.status(200).json({ application });
  };

  const remove: RequestHandler<{ id: string }> = async (req, res) => {
    await service.remove(currentUserId(req), req.params.id);
    res.status(204).end();
  };

  return { create, list, listJourneys, getById, update, remove };
};
