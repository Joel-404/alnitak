import { Router } from 'express';
import { createApplicationStatusController } from '../controllers/application-status.controller.ts';
import { requireAuth } from '../middlewares/require-auth.ts';
import { validateBody, validateParams } from '../middlewares/validate.ts';
import { applicationIdParamSchema, changeStatusSchema } from '../schemas/applications.schemas.ts';
import type { ApplicationStatusService } from '../services/application-status.service.ts';

export const createApplicationStatusRouter = (service: ApplicationStatusService) => {
  const router = Router();
  const controller = createApplicationStatusController(service);

  router.post(
    '/:id/status',
    requireAuth,
    validateParams(applicationIdParamSchema),
    validateBody(changeStatusSchema),
    controller.changeStatus,
  );

  router.get(
    '/:id/events',
    requireAuth,
    validateParams(applicationIdParamSchema),
    controller.listHistory,
  );

  return router;
};
