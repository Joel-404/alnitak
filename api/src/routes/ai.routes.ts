import { Router } from 'express';
import { createMatchController } from '../controllers/match.controller.ts';
import { requireAuth } from '../middlewares/require-auth.ts';
import type { MatchService } from '../services/match.service.ts';

export const createAiRouter = (service: MatchService) => {
  const router = Router();
  const controller = createMatchController(service);

  router.get('/usage', requireAuth, controller.usage);

  return router;
};
