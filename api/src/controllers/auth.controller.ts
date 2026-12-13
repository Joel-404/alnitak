import type { RequestHandler } from 'express';
import type { AuthService } from '../services/auth.service.ts';

export const createAuthController = (auth: AuthService) => {
  const register: RequestHandler = async (req, res) => {
    const user = await auth.register(req.body);
    res.status(201).json({ user });
  };

  const login: RequestHandler = async (req, res) => {
    const result = await auth.login(req.body);
    res.status(200).json(result);
  };

  return { register, login };
};
