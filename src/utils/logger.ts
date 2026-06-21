/**
 * pino logger that mirrors important events into the `logs` table.
 * Use `log.*` for console; use `audit()` to also persist a structured trail.
 */
import pino from 'pino';
import { env } from '../config/env';

export const log = pino({
  level: env.LOG_LEVEL,
  transport:
    env.NODE_ENV === 'development'
      ? { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss' } }
      : undefined,
});

export interface AuditEntry {
  level?: 'info' | 'warn' | 'error';
  scope: string;
  action: string;
  refType?: string;
  refId?: number;
  message?: string;
  meta?: Record<string, unknown>;
}

/**
 * Writes a structured audit row to `logs` AND emits to console.
 * Imported lazily to avoid a circular dependency with the db client.
 */
export async function audit(entry: AuditEntry): Promise<void> {
  const level = entry.level ?? 'info';
  log[level]({ scope: entry.scope, action: entry.action, ...entry.meta }, entry.message ?? entry.action);
  try {
    const { query } = await import('../db/client');
    await query(
      `INSERT INTO logs (level, scope, action, ref_type, ref_id, message, meta)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [
        level,
        entry.scope,
        entry.action,
        entry.refType ?? null,
        entry.refId ?? null,
        entry.message ?? null,
        entry.meta ? JSON.stringify(entry.meta) : null,
      ],
    );
  } catch (err) {
    // Never let logging break the pipeline.
    log.warn({ err }, 'audit write failed');
  }
}
