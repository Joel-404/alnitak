import app from './app.ts';
import { env } from './config/env.ts';
import { pool } from './db/pool.ts';

const server = app.listen(env.port, () => {
  console.log(`Alnitak API running on port ${env.port} (${env.nodeEnv})`);
});

const shutdown = (signal: NodeJS.Signals) => {
  console.log(`${signal} received, shutting down`);
  server.close(async () => {
    await pool.end();
    process.exit(0);
  });
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
