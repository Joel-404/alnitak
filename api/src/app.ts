import express from 'express';
import { env } from './config/env.ts';
import { pool } from './db/pool.ts';
import { errorHandler } from './middlewares/error-handler.ts';
import { notFound } from './middlewares/not-found.ts';
import { createRegisterLimiter } from './middlewares/rate-limit.ts';
import { createApplicationsRepository } from './repositories/applications.repository.ts';
import { createResumesRepository } from './repositories/resumes.repository.ts';
import { createUsersRepository } from './repositories/users.repository.ts';
import { createApplicationStatusRouter } from './routes/application-status.routes.ts';
import { createApplicationsRouter } from './routes/applications.routes.ts';
import { createAuthRouter } from './routes/auth.routes.ts';
import healthRoutes from './routes/health.routes.ts';
import { createResumesRouter } from './routes/resumes.routes.ts';
import { createApplicationStatusService } from './services/application-status.service.ts';
import { createApplicationsService } from './services/applications.service.ts';
import { createAuthService } from './services/auth.service.ts';
import { createResumesService } from './services/resumes.service.ts';

const usersRepository = createUsersRepository(pool);
const authService = createAuthService(usersRepository);
const applicationsRepository = createApplicationsRepository(pool);
const applicationStatusService = createApplicationStatusService(applicationsRepository);
const applicationsService = createApplicationsService(applicationsRepository);
const resumesService = createResumesService(createResumesRepository(pool));

const app = express();

// Behind a proxy (Render), req.ip is the proxy's address unless Express trusts it to report
// the client's IP in X-Forwarded-For. The rate limits key on req.ip, so this must be right.
app.set('trust proxy', env.trustProxy);
app.disable('x-powered-by');

app.use(express.json());

app.use('/health', healthRoutes);
app.use(
  '/auth',
  createAuthRouter(authService, {
    registerLimiter: createRegisterLimiter({ limit: env.registerRateLimit }),
  }),
);
app.use('/applications', createApplicationsRouter(applicationsService));
app.use('/applications', createApplicationStatusRouter(applicationStatusService));
app.use('/resumes', createResumesRouter(resumesService));

app.use(notFound);
app.use(errorHandler);

export default app;
