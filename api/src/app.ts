import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { createLlmClient } from './ai/create-llm-client.ts';
import type { LlmClient } from './ai/llm-client.ts';
import { env } from './config/env.ts';
import { pool } from './db/pool.ts';
import { errorHandler } from './middlewares/error-handler.ts';
import { notFound } from './middlewares/not-found.ts';
import { createApiLimiter, createRegisterLimiter } from './middlewares/rate-limit.ts';
import { createAiUsageRepository } from './repositories/ai-usage.repository.ts';
import { createApplicationsRepository } from './repositories/applications.repository.ts';
import { createMatchAnalysesRepository } from './repositories/match-analyses.repository.ts';
import { createResumesRepository } from './repositories/resumes.repository.ts';
import { createUsersRepository } from './repositories/users.repository.ts';
import { createApplicationStatusRouter } from './routes/application-status.routes.ts';
import { createAiRouter } from './routes/ai.routes.ts';
import { createApplicationsRouter } from './routes/applications.routes.ts';
import { createAuthRouter } from './routes/auth.routes.ts';
import healthRoutes from './routes/health.routes.ts';
import { createMatchRouter } from './routes/match.routes.ts';
import { createResumesRouter } from './routes/resumes.routes.ts';
import { createApplicationStatusService } from './services/application-status.service.ts';
import { createApplicationsService } from './services/applications.service.ts';
import { createAuthService } from './services/auth.service.ts';
import { createMatchService } from './services/match.service.ts';
import { createResumesService } from './services/resumes.service.ts';

type AppOptions = {
  // Tests pass a fake client, or null to check the "not configured" path.
  llm?: LlmClient | null;
  aiDailyLimit?: number;
  requestLimit?: number;
};

// PostgreSQL text cannot hold a NUL character, and text copied from a PDF sometimes has one.
// Removed here, while the JSON is read, so no field of any route has to remember it.
const withoutNul = (key: string, value: unknown) =>
  typeof value === 'string' ? value.replaceAll('\0', '') : value;

export const createApp = ({
  llm = createLlmClient(env),
  aiDailyLimit = env.aiDailyLimit,
  requestLimit,
}: AppOptions = {}) => {
  const usersRepository = createUsersRepository(pool);
  const authService = createAuthService(usersRepository);
  const applicationsRepository = createApplicationsRepository(pool);
  const applicationStatusService = createApplicationStatusService(applicationsRepository);
  const applicationsService = createApplicationsService(applicationsRepository);
  const resumesRepository = createResumesRepository(pool);
  const resumesService = createResumesService(resumesRepository);
  const matchService = createMatchService({
    applications: applicationsRepository,
    resumes: resumesRepository,
    analyses: createMatchAnalysesRepository(pool),
    aiUsage: createAiUsageRepository(pool),
    llm,
    dailyLimit: aiDailyLimit,
  });

  const app = express();

  // Behind a proxy (Render), req.ip is the proxy's address unless Express trusts it to report
  // the client's IP in X-Forwarded-For. The rate limits key on req.ip, so this must be right.
  app.set('trust proxy', env.trustProxy);
  // Also removes X-Powered-By.
  app.use(helmet());
  app.use((req, res, next) => {
    // Answers hold CVs and private notes: neither the browser nor a proxy may keep a copy.
    res.set('Cache-Control', 'no-store');
    next();
  });

  // Before everything else, so error responses (401, 429...) also carry the CORS headers.
  // Without them the browser hides the response and the web client cannot show the message.
  app.use(cors({ origin: env.webOrigins, maxAge: 600 }));
  // Before the limit: Render checks it all the time, and a 429 would look like a crash.
  app.use('/health', healthRoutes);
  app.use(createApiLimiter({ limit: requestLimit }));
  app.use(express.json({ reviver: withoutNul }));

  // The bare URL is what people open first: point them somewhere useful instead of a 404.
  app.get('/', (req, res) => {
    res.status(200).json({
      name: 'Alnitak API',
      description: 'Job application tracker with AI-powered CV-to-offer matching',
      web: 'https://alnitak-web.onrender.com',
      health: '/health',
      demo: 'POST /auth/demo returns a read-only token, no account needed',
      source: 'https://github.com/Joel-404/alnitak',
    });
  });
  app.use(
    '/auth',
    createAuthRouter(authService, {
      registerLimiter: createRegisterLimiter({ limit: env.registerRateLimit }),
    }),
  );
  app.use('/applications', createApplicationsRouter(applicationsService));
  app.use('/applications', createApplicationStatusRouter(applicationStatusService));
  app.use('/applications', createMatchRouter(matchService));
  app.use('/resumes', createResumesRouter(resumesService));
  app.use('/ai', createAiRouter(matchService));

  app.use(notFound);
  app.use(errorHandler);

  return app;
};

export default createApp();
