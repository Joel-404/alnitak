import { Router } from 'express';
import { createApplicationsController } from '../controllers/applications.controller.ts';
import { requireAuth } from '../middlewares/require-auth.ts';
import { validateBody } from '../middlewares/validate.ts';
import { createApplicationSchema } from '../schemas/applications.schemas.ts';
import type { ApplicationsService } from '../services/applications.service.ts';

export const createApplicationsRouter = (service: ApplicationsService) => {
  const router = Router();
  const controller = createApplicationsController(service);

  router.post('/', requireAuth, validateBody(createApplicationSchema), controller.create);
  router.get('/', requireAuth, controller.list);

  return router;
};
