import { type RequestHandler, Router } from 'express';
import { createAuthController } from '../controllers/auth.controller.ts';
import { createLoginLimiter } from '../middlewares/rate-limit.ts';
import { requireAuth } from '../middlewares/require-auth.ts';
import { validateBody } from '../middlewares/validate.ts';
import { loginSchema, registerSchema } from '../schemas/auth.schemas.ts';
import type { AuthService } from '../services/auth.service.ts';

type AuthRouterOptions = {
  loginLimiter?: RequestHandler;
};

export const createAuthRouter = (
  auth: AuthService,
  { loginLimiter = createLoginLimiter() }: AuthRouterOptions = {},
) => {
  const router = Router();
  const controller = createAuthController(auth);

  router.post('/register', validateBody(registerSchema), controller.register);
  router.post('/login', loginLimiter, validateBody(loginSchema), controller.login);
  router.get('/me', requireAuth, controller.me);

  return router;
};
