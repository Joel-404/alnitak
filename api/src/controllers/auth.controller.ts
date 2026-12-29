import type { RequestHandler } from 'express';
import type { AuthService } from '../services/auth.service.ts';
import { HttpError } from '../utils/http-error.ts';

export const createAuthController = (auth: AuthService) => {
  const register: RequestHandler = async (req, res) => {
    const user = await auth.register(req.body);
    res.status(201).json({ user });
  };

  const login: RequestHandler = async (req, res) => {
    const result = await auth.login(req.body);
    res.status(200).json(result);
  };

  const demo: RequestHandler = async (req, res) => {
    res.status(200).json(await auth.demo());
  };

  const me: RequestHandler = async (req, res) => {
    if (!req.userId) {
      throw new HttpError(401, 'Missing or malformed Authorization header');
    }

    const user = await auth.getCurrentUser(req.userId);
    res.status(200).json({ user });
  };

  const deleteMe: RequestHandler = async (req, res) => {
    if (!req.userId) {
      throw new HttpError(401, 'Missing or malformed Authorization header');
    }

    await auth.deleteAccount(req.userId, req.body.password);
    res.status(204).end();
  };

  return { register, login, demo, me, deleteMe };
};
