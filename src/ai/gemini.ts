/**
 * Thin wrapper around the Google Gen AI SDK (@google/genai).
 * All AI content generation in this project goes through here.
 *
 * Calls are SERIALIZED and SPACED (GEMINI_MIN_INTERVAL_MS apart) so we stay under
 * the free-tier per-minute rate limit, and 429s are backed off (respecting the
 * server's suggested retry delay) instead of hammered.
 */
import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env';
import { log } from '../utils/logger';

const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ── Call scheduler: one-at-a-time, minimum gap between calls ───────────────
let queue: Promise<unknown> = Promise.resolve();
let lastCallAt = 0;

function schedule<T>(fn: () => Promise<T>): Promise<T> {
  const run = async (): Promise<T> => {
    const wait = Math.max(0, lastCallAt + env.GEMINI_MIN_INTERVAL_MS - Date.now());
    if (wait > 0) await sleep(wait);
    try {
      return await fn();
    } finally {
      lastCallAt = Date.now();
    }
  };
  const result = queue.then(run, run);
  queue = result.catch(() => undefined);
  return result;
}

function isRateLimit(err: unknown): boolean {
  const e = err as { status?: number; code?: number; message?: string };
  const status = e?.status ?? e?.code;
  const msg = String(e?.message ?? err);
  return status === 429 || /RESOURCE_EXHAUSTED|429|rate.?limit|quota/i.test(msg);
}

/** Pulls a suggested retry delay (seconds) out of the error, if the API gave one. */
function retryDelayMs(err: unknown, attempt: number): number {
  const msg = String((err as { message?: string })?.message ?? err);
  const m = msg.match(/retryDelay"?:\s*"?(\d+)s/i);
  if (m) return (Number(m[1]) + 1) * 1000;
  // Otherwise climb 15s → 30s → 45s … to clear a per-minute window.
  return Math.min(60000, 15000 * (attempt + 1));
}

async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < env.GEMINI_MAX_RETRIES; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const wait = isRateLimit(err) ? retryDelayMs(err, attempt) : 500 * 2 ** attempt;
      log.warn(
        { attempt: attempt + 1, rateLimited: isRateLimit(err), waitMs: wait },
        'Gemini call failed, retrying',
      );
      await sleep(wait);
    }
  }
  throw lastErr;
}

interface GenerateOptions {
  system?: string;
  temperature?: number;
}

/** Generate free-form text. */
export function generateText(prompt: string, opts: GenerateOptions = {}): Promise<string> {
  return schedule(() =>
    withRetry(async () => {
      const res = await ai.models.generateContent({
        model: env.GEMINI_MODEL,
        contents: prompt,
        config: { systemInstruction: opts.system, temperature: opts.temperature ?? 0.7 },
      });
      return (res.text ?? '').trim();
    }),
  );
}

/** Generate JSON constrained to a schema and parse it. */
export function generateJson<T>(
  prompt: string,
  jsonSchema: Record<string, unknown>,
  opts: GenerateOptions = {},
): Promise<T> {
  return schedule(() =>
    withRetry(async () => {
      const res = await ai.models.generateContent({
        model: env.GEMINI_MODEL,
        contents: prompt,
        config: {
          systemInstruction: opts.system,
          temperature: opts.temperature ?? 0.2,
          responseMimeType: 'application/json',
          responseSchema: jsonSchema,
        },
      });
      return JSON.parse(res.text ?? '{}') as T;
    }),
  );
}
