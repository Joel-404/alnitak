import { Router } from 'express';
import { createAuthController } from '../controllers/auth.controller.ts';
import { requireAuth } from '../middlewares/require-auth.ts';
import { validateBody } from '../middlewares/validate.ts';
import { loginSchema, registerSchema } from '../schemas/auth.schemas.ts';
import type { AuthService } from '../services/auth.service.ts';

export const createAuthRouter = (auth: AuthService) => {
  const router = Router();
  const controller = createAuthController(auth);

  router.post('/register', validateBody(registerSchema), controller.register);
  router.post('/login', validateBody(loginSchema), controller.login);
  router.get('/me', requireAuth, controller.me);

  return router;
};
