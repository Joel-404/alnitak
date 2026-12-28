import { Router } from 'express';
import { createApplicationsController } from '../controllers/applications.controller.ts';
import { requireAuth } from '../middlewares/require-auth.ts';
import { validateBody, validateParams } from '../middlewares/validate.ts';
import {
  applicationIdParamSchema,
  createApplicationSchema,
  updateApplicationSchema,
} from '../schemas/applications.schemas.ts';
import type { ApplicationsService } from '../services/applications.service.ts';

export const createApplicationsRouter = (service: ApplicationsService) => {
  const router = Router();
  const controller = createApplicationsController(service);
  const validId = validateParams(applicationIdParamSchema);

  router.post('/', requireAuth, validateBody(createApplicationSchema), controller.create);
  router.get('/', requireAuth, controller.list);
  // Before /:id, which would take "journeys" for an id.
  router.get('/journeys', requireAuth, controller.listJourneys);
  router.get('/:id', requireAuth, validId, controller.getById);
  router.patch(
    '/:id',
    requireAuth,
    validId,
    validateBody(updateApplicationSchema),
    controller.update,
  );
  router.delete('/:id', requireAuth, validId, controller.remove);

  return router;
};
