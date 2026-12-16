import { Router } from 'express';
import { env } from '../config/env.ts';
import { pool } from '../db/pool.ts';

const router = Router();

router.get('/', async (req, res) => {
  let database = 'ok';

  try {
    await pool.query('SELECT 1');
  } catch (err) {
    console.error('Health check database error:', err instanceof Error ? err.message : err);
    database = 'unreachable';
  }

  const healthy = database === 'ok';

  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'ok' : 'degraded',
    database,
    ai: env.anthropicApiKey ? 'configured' : 'not_configured',
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

export default router;
