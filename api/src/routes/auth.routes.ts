import { type RequestHandler, Router } from 'express';
import { createAuthController } from '../controllers/auth.controller.ts';
import { createLoginLimiter, createRegisterLimiter } from '../middlewares/rate-limit.ts';
import { requireAuth } from '../middlewares/require-auth.ts';
import { validateBody } from '../middlewares/validate.ts';
import { loginSchema, registerSchema } from '../schemas/auth.schemas.ts';
import type { AuthService } from '../services/auth.service.ts';

type AuthRouterOptions = {
  loginLimiter?: RequestHandler;
  registerLimiter?: RequestHandler;
};

export const createAuthRouter = (
  auth: AuthService,
  {
    loginLimiter = createLoginLimiter(),
    registerLimiter = createRegisterLimiter(),
  }: AuthRouterOptions = {},
) => {
  const router = Router();
  const controller = createAuthController(auth);

  router.post('/register', registerLimiter, validateBody(registerSchema), controller.register);
  router.post('/login', loginLimiter, validateBody(loginSchema), controller.login);
  router.post('/demo', controller.demo);
  router.get('/me', requireAuth, controller.me);

  return router;
};
