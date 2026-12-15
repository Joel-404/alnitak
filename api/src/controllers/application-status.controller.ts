import type { RequestHandler } from 'express';
import type { ApplicationStatusService } from '../services/application-status.service.ts';
import { HttpError } from '../utils/http-error.ts';

export const createApplicationStatusController = (service: ApplicationStatusService) => {
  const changeStatus: RequestHandler<{ id: string }> = async (req, res) => {
    if (!req.userId) {
      throw new HttpError(401, 'Missing or malformed Authorization header');
    }

    const application = await service.changeStatus(req.userId, req.params.id, req.body);
    res.status(200).json({ application });
  };

  const listHistory: RequestHandler<{ id: string }> = async (req, res) => {
    if (!req.userId) {
      throw new HttpError(401, 'Missing or malformed Authorization header');
    }

    const events = await service.listHistory(req.userId, req.params.id);
    res.status(200).json({ events });
  };

  return { changeStatus, listHistory };
};
