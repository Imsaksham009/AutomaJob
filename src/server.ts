/**
 * Fastify HTTP API — the surface n8n (and curl) trigger. Heavy work lives in the
 * pipeline/platform/ai layers; this file just wires routes to them.
 */
import Fastify from 'fastify';
import { env } from './config/env';
import { log } from './utils/logger';
import { ping } from './db/client';
import { discoverNaukri, discoverLinkedIn } from './pipeline/discover';
import { qualifyNew } from './pipeline/qualify';
import { applyQualified, executeApproval } from './pipeline/applyPipeline';
import { runOutreach, runFollowups } from './outreach';
import { getDailySummary } from './db/repositories/stats';
import { startNotifier, onApproval, sendNotification, notifyDailySummary } from './notify';

const app = Fastify({ logger: false });

app.get('/health', async () => {
  const db = await ping();
  return { ok: true, db, autoApply: env.AUTO_APPLY, autoMessage: env.AUTO_MESSAGE };
});

// ── Naukri pipeline ───────────────────────────────────────
app.post('/discover/naukri', async () => discoverNaukri());
app.post('/qualify', async () => qualifyNew());
app.post('/apply', async () => applyQualified());

// ── Approvals (Telegram callbacks + manual/n8n) ───────────
app.post('/actions/:id/approve', async (req) => {
  const id = Number((req.params as { id: string }).id);
  await executeApproval(id, 'approve');
  return { ok: true, id, decision: 'approve' };
});
app.post('/actions/:id/reject', async (req) => {
  const id = Number((req.params as { id: string }).id);
  await executeApproval(id, 'reject');
  return { ok: true, id, decision: 'reject' };
});

// ── Daily summary ─────────────────────────────────────────
app.post('/summary', async () => {
  const summary = await getDailySummary();
  await notifyDailySummary(summary);
  return summary;
});

// ── LinkedIn discovery (Easy Apply jobs) ──────────────────
app.post('/discover/linkedin', async () => discoverLinkedIn());

// ── Phase-2 stubs (wired, not yet implemented) ────────────
app.post('/outreach/run', async (_req, reply) =>
  reply.code(501).send({ error: 'Outreach is Phase 2' }),
);
app.post('/followups/run', async () => runFollowups());

async function main() {
  // Discord approve/reject buttons drive the apply pipeline.
  onApproval(executeApproval);
  await startNotifier();

  await app.listen({ port: env.PORT, host: '0.0.0.0' });
  log.info(`🚀 Job agent API listening on http://localhost:${env.PORT}`);
  await sendNotification('🤖 Job agent service started.').catch(() => undefined);
}

main().catch((err) => {
  log.error({ err }, 'failed to start server');
  process.exit(1);
});
