import { Router } from 'express';
import { z } from 'zod';
import { createMatchController } from '../controllers/match.controller.ts';
import { requireAuth, requireAuthDemoAware } from '../middlewares/require-auth.ts';
import { validateBody, validateParams } from '../middlewares/validate.ts';
import { applicationIdParamSchema } from '../schemas/applications.schemas.ts';
import type { MatchService } from '../services/match.service.ts';

export const matchRequestSchema = z.object({
  resumeId: z.string().regex(/^[1-9][0-9]{0,17}$/, 'Invalid resume id'),
});

export const createMatchRouter = (service: MatchService) => {
  const router = Router();
  const controller = createMatchController(service);
  const validId = validateParams(applicationIdParamSchema);

  router.post(
    '/:id/match',
    requireAuthDemoAware,
    validId,
    validateBody(matchRequestSchema),
    controller.analyze,
  );
  router.get('/:id/matches', requireAuth, validId, controller.list);

  return router;
};
