import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.string().regex(/^\d+$/, 'must be a non-negative integer').transform(Number),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32),
  // Accounts that can be created from one IP per hour. Tests raise it because they register many users.
  REGISTER_RATE_LIMIT: z
    .string()
    .regex(/^[1-9]\d*$/, 'must be a positive integer')
    .default('5')
    .transform(Number),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  const fields = result.error.issues.map((issue) => issue.path.join('.')).join(', ');
  throw new Error(`Missing or invalid environment variables: ${fields}`);
}

export const env = {
  nodeEnv: result.data.NODE_ENV,
  port: result.data.PORT,
  databaseUrl: result.data.DATABASE_URL,
  jwtSecret: result.data.JWT_SECRET,
  registerRateLimit: result.data.REGISTER_RATE_LIMIT,
};
