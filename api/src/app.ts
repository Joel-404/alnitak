import express from 'express';
import { pool } from './db/pool.ts';
import { errorHandler } from './middlewares/error-handler.ts';
import { notFound } from './middlewares/not-found.ts';
import { createUsersRepository } from './repositories/users.repository.ts';
import { createAuthRouter } from './routes/auth.routes.ts';
import healthRoutes from './routes/health.routes.ts';
import { createAuthService } from './services/auth.service.ts';

const usersRepository = createUsersRepository(pool);
const authService = createAuthService(usersRepository);

const app = express();

app.use(express.json());

app.use('/health', healthRoutes);
app.use('/auth', createAuthRouter(authService));

app.use(notFound);
app.use(errorHandler);

export default app;
