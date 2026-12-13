import type { RequestHandler } from 'express';
import type { AuthService } from '../services/auth.service.ts';

export const createAuthController = (auth: AuthService) => {
  const register: RequestHandler = async (req, res) => {
    const user = await auth.register(req.body);
    res.status(201).json({ user });
  };

  return { register };
};
