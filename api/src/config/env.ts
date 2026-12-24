import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.string().regex(/^\d+$/, 'must be a non-negative integer').transform(Number),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32),
  // Proxies between the client and the API (1 on Render). 0 trusts none, so X-Forwarded-For is ignored.
  TRUST_PROXY: z
    .string()
    .regex(/^\d+$/, 'must be a non-negative integer')
    .default('0')
    .transform(Number),
  // Browser origins allowed to call the API, separated by commas. Empty allows none.
  // An origin has no path or trailing slash; a wrong one would silently never match.
  WEB_ORIGINS: z
    .string()
    .default('')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    )
    .refine((origins) =>
      origins.every((origin) => URL.canParse(origin) && new URL(origin).origin === origin),
    ),
  // Without a key the API still runs; only the AI endpoints answer 503.
  // An empty value (ANTHROPIC_API_KEY=) counts as not set.
  ANTHROPIC_API_KEY: z
    .string()
    .optional()
    .transform((value) => value || undefined),
  ANTHROPIC_MODEL: z.string().min(1).default('claude-haiku-5-5'),
  // Real model calls each user can make per UTC day. Cached answers do not count.
  AI_DAILY_LIMIT: z
    .string()
    .regex(/^[1-9]\d*$/, 'must be a positive integer')
    .default('10')
    .transform(Number),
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
  trustProxy: result.data.TRUST_PROXY,
  webOrigins: result.data.WEB_ORIGINS,
  anthropicApiKey: result.data.ANTHROPIC_API_KEY,
  anthropicModel: result.data.ANTHROPIC_MODEL,
  aiDailyLimit: result.data.AI_DAILY_LIMIT,
};
