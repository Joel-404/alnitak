import { Router } from 'express';
import { createResumesController } from '../controllers/resumes.controller.ts';
import { requireAuth } from '../middlewares/require-auth.ts';
import { validateBody, validateParams } from '../middlewares/validate.ts';
import {
  createResumeSchema,
  resumeIdParamSchema,
  updateResumeSchema,
} from '../schemas/resumes.schemas.ts';
import type { ResumesService } from '../services/resumes.service.ts';

export const createResumesRouter = (service: ResumesService) => {
  const router = Router();
  const controller = createResumesController(service);
  const validId = validateParams(resumeIdParamSchema);

  router.use(requireAuth);

  router.post('/', validateBody(createResumeSchema), controller.create);
  router.get('/', controller.list);
  router.get('/:id', validId, controller.getById);
  router.patch('/:id', validId, validateBody(updateResumeSchema), controller.update);
  router.delete('/:id', validId, controller.remove);

  return router;
};
