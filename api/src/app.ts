import express from 'express';
import healthRoutes from './routes/health.routes.ts';
import { notFound } from './middlewares/not-found.ts';
import { errorHandler } from './middlewares/error-handler.ts';

const app = express();

app.use(express.json());
app.use('/health', healthRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
