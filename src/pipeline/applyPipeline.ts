/**
 * Apply pipeline. For each qualified Naukri job:
 *   - external career site  → skip + store reason
 *   - on-platform apply     → AUTO_APPLY ? submit now : generate + request approval
 *
 * Approvals are executed by `executeApproval`, invoked from the Discord approval
 * buttons and the /actions/:id endpoints.
 */
import { env } from '../config/env';
import {
  listJobsByStatus,
  getJob,
  setJobStatus,
} from '../db/repositories/jobs';
import {
  ensureApplication,
  getApplication,
  setApplicationStatus,
  saveAnswers,
} from '../db/repositories/applications';
import {
  createApproval,
  getApproval,
  resolveApproval,
} from '../db/repositories/approvals';
import { incrementCounter } from '../db/repositories/counters';
import { applyToJob } from '../platforms/naukri/apply';
import { easyApply } from '../platforms/linkedin';
import { sendApprovedMessage, rejectMessage } from '../outreach';
import type { Job } from '../db/types';
import { audit } from '../utils/logger';
import { sendApprovalCard, notifyApplied } from '../notify';

/** Dispatches to the right platform applier; both return the same ApplyResult. */
function applyForJob(job: Job, opts: { dryRun: boolean }) {
  const target = { url: job.url as string, title: job.title, companyName: job.company_name ?? undefined };
  return job.platform === 'linkedin' ? easyApply(target, opts) : applyToJob(target, opts);
}

export interface ApplyRunResult {
  processed: number;
  submitted: number;
  skipped: number;
  pendingApproval: number;
}

/** Processes all qualified jobs. */
export async function applyQualified(limit = 15): Promise<ApplyRunResult> {
  const jobs = await listJobsByStatus('qualified', limit);
  const result: ApplyRunResult = { processed: 0, submitted: 0, skipped: 0, pendingApproval: 0 };

  for (const job of jobs) {
    result.processed++;
    if (!job.url) {
      await setJobStatus(job.id, 'failed');
      continue;
    }

    const outcome = await applyForJob(job, { dryRun: !env.AUTO_APPLY });

    const application = await ensureApplication(
      job.id,
      outcome.applyType,
      env.AUTO_APPLY ? 'pending' : 'needs_approval',
    );
    if (outcome.answers.length) await saveAnswers(application.id, outcome.answers);

    // External / unsupported → skip with reason.
    if (outcome.applyType === 'external' || outcome.skipReason) {
      await setApplicationStatus(application.id, 'skipped', { skipReason: outcome.skipReason });
      await setJobStatus(job.id, 'skipped');
      result.skipped++;
      await audit({
        scope: 'apply',
        action: 'skipped',
        refType: 'job',
        refId: job.id,
        message: outcome.skipReason ?? 'skipped',
      });
      continue;
    }

    if (env.AUTO_APPLY) {
      if (outcome.applied) {
        await setApplicationStatus(application.id, 'submitted', { submitted: true });
        await setJobStatus(job.id, 'applied');
        await incrementCounter('applications_sent');
        result.submitted++;
        await notifyApplied({ title: job.title, companyName: job.company_name ?? undefined });
        await audit({ scope: 'apply', action: 'submitted', refType: 'job', refId: job.id });
      } else {
        await setApplicationStatus(application.id, 'failed', { error: outcome.error });
        await setJobStatus(job.id, 'failed');
        result.skipped++;
      }
      continue;
    }

    // Approval mode: create approval + push a Telegram card.
    const approval = await createApproval({
      kind: 'apply',
      refId: application.id,
      summary: `Apply: ${job.title} @ ${job.company_name ?? 'company'}`,
      payload: { jobId: job.id, applicationId: application.id },
    });
    result.pendingApproval++;
    const answersPreview = outcome.answers
      .map((a) => `• ${a.question}: ${a.answer}`)
      .join('\n');
    await sendApprovalCard(
      approval.id,
      [
        `**Apply?** ${job.title}`,
        job.company_name ? `Company: ${job.company_name}` : '',
        `Match: ${job.match_score ?? '—'}`,
        answersPreview ? `\n**Answers**\n${answersPreview}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    );
    await audit({ scope: 'apply', action: 'awaiting_approval', refType: 'job', refId: job.id });
  }

  return result;
}

/** Executes or cancels a pending approval (Telegram button / /actions endpoint). */
export async function executeApproval(
  approvalId: number,
  decision: 'approve' | 'reject',
): Promise<void> {
  const approval = await getApproval(approvalId);
  if (!approval || approval.status !== 'pending') return;

  if (decision === 'reject') {
    await resolveApproval(approvalId, 'rejected');
    if (approval.kind === 'apply') {
      await setApplicationStatus(approval.ref_id, 'skipped', { skipReason: 'Rejected by user' });
    } else if (approval.kind === 'message') {
      await rejectMessage(approval.ref_id);
    }
    await audit({ scope: 'approval', action: 'rejected', refType: 'approval', refId: approvalId });
    return;
  }

  // Approved outreach message → send the connection request + note.
  if (approval.kind === 'message') {
    await sendApprovedMessage(approval.ref_id);
    await resolveApproval(approvalId, 'executed');
    return;
  }

  const application = await getApplication(approval.ref_id);
  if (!application) return;
  const job = await getJob(application.job_id);
  if (!job || !job.url) return;

  const outcome = await applyForJob(job, { dryRun: false });

  if (outcome.applied) {
    await setApplicationStatus(application.id, 'submitted', { submitted: true });
    await setJobStatus(job.id, 'applied');
    await incrementCounter('applications_sent');
    await resolveApproval(approvalId, 'executed');
    await notifyApplied({ title: job.title, companyName: job.company_name ?? undefined });
    await audit({ scope: 'apply', action: 'submitted', refType: 'job', refId: job.id });
  } else {
    await setApplicationStatus(application.id, 'failed', {
      error: outcome.error ?? outcome.skipReason,
    });
    await setJobStatus(job.id, 'failed');
    await resolveApproval(approvalId, 'failed');
    await audit({
      scope: 'apply',
      action: 'failed',
      refType: 'job',
      refId: job.id,
      message: outcome.error ?? outcome.skipReason,
    });
  }
}
