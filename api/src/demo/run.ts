// Creates or refreshes the demo account: `npm run seed:demo`. Safe to run any number of times.
import { pool } from '../db/pool.ts';
import { seedDemo } from './seed-demo.ts';

try {
  await seedDemo(pool);
  console.log('Demo account ready');
} catch (err) {
  console.error('Demo seed failed:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await pool.end();
}
