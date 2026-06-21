/**
 * Loads and validates environment configuration once at startup.
 * Importing this module elsewhere gives a fully-typed, validated `env`.
 */
import 'dotenv/config';
import { z } from 'zod';

const boolish = z
  .string()
  .optional()
  .transform((v) => v === 'true' || v === '1');

const schema = z.object({
  PORT: z.coerce.number().default(4000),
  NODE_ENV: z.string().default('development'),
  LOG_LEVEL: z.string().default('info'),

  DATABASE_URL: z.string().optional(),
  PGHOST: z.string().default('localhost'),
  PGPORT: z.coerce.number().default(5432),
  PGUSER: z.string().default('jobagent'),
  PGPASSWORD: z.string().default('jobagent'),
  PGDATABASE: z.string().default('jobagent'),

  GEMINI_API_KEY: z.string().min(1, 'GEMINI_API_KEY is required'),
  GEMINI_MODEL: z.string().default('gemini-2.5-flash'),
  // Min gap between Gemini calls (ms). Free-tier flash ~15 req/min → ~4500ms keeps us under.
  GEMINI_MIN_INTERVAL_MS: z.coerce.number().default(4500),
  GEMINI_MAX_RETRIES: z.coerce.number().default(5),

  DISCORD_BOT_TOKEN: z.string().optional(),
  DISCORD_CHANNEL_ID: z.string().optional(),

  AUTO_APPLY: boolish,
  AUTO_MESSAGE: boolish,
  MATCH_SCORE_THRESHOLD: z.coerce.number().default(75),

  MAX_RECRUITER_MESSAGES_PER_DAY: z.coerce.number().default(20),
  MAX_EMPLOYEE_MESSAGES_PER_DAY: z.coerce.number().default(20),
  MAX_CONNECTION_REQUESTS_PER_DAY: z.coerce.number().default(30),
  MAX_EMPLOYEES_PER_COMPANY: z.coerce.number().default(5),

  SESSIONS_DIR: z.string().default('.sessions'),
  HEADLESS: boolish,

  // Browser binary: point at a real installed Chromium-based browser (Brave/Chrome)
  // via BROWSER_EXECUTABLE_PATH, OR set BROWSER_CHANNEL=chrome|msedge, OR leave both
  // empty to use Playwright's bundled Chromium (`npm run pw:install`).
  BROWSER_EXECUTABLE_PATH: z.string().optional(),
  BROWSER_CHANNEL: z.string().optional(),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  // eslint-disable-next-line no-console
  console.error('❌ Invalid environment configuration:');
  for (const issue of parsed.error.issues) {
    // eslint-disable-next-line no-console
    console.error(`   - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = parsed.data;
export type Env = typeof env;

/** Discord is optional; this tells callers whether it's usable. */
export const discordEnabled =
  !!env.DISCORD_BOT_TOKEN &&
  env.DISCORD_BOT_TOKEN !== 'replace-me' &&
  !!env.DISCORD_CHANNEL_ID &&
  env.DISCORD_CHANNEL_ID !== 'replace-me';
