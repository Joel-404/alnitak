import { randomBytes } from 'node:crypto';
import argon2 from 'argon2';
import type { Pool } from 'pg';
import { replaceDemoData } from '../repositories/demo.repository.ts';
import { DEMO_ANALYSIS_MODEL, DEMO_PROMPT_VERSION, demoData } from './demo-data.ts';

export const seedDemo = async (pool: Pool, now = new Date()) =>
  replaceDemoData(pool, {
    data: demoData,
    // A random password that is never stored or shown: the only way in is POST /auth/demo.
    passwordHash: await argon2.hash(randomBytes(32).toString('hex')),
    analysisModel: DEMO_ANALYSIS_MODEL,
    promptVersion: DEMO_PROMPT_VERSION,
    now,
  });
