import type { RequestHandler } from 'express';
import type { ApplicationsService } from '../services/applications.service.ts';
import { HttpError } from '../utils/http-error.ts';

export const createApplicationsController = (service: ApplicationsService) => {
  const create: RequestHandler = async (req, res) => {
    if (!req.userId) {
      throw new HttpError(401, 'Missing or malformed Authorization header');
    }

    const application = await service.create(req.userId, req.body);
    res.status(201).json({ application });
  };

  return { create };
};
