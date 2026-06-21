/**
 * Outreach orchestration.
 *
 * For each qualified/applied job: find recruiters + employees, draft a personalized
 * message via Gemini, and either send it (AUTO_MESSAGE=true) or push a Discord
 * approval card. Outreach is a "connection request + note". Daily caps and the
 * per-company employee limit are enforced. Follow-ups nudge non-responders.
 */
import { env } from '../config/env';
import { getJob, listJobsNeedingOutreach } from '../db/repositories/jobs';
import {
  insertRecruiterIfNew,
  insertEmployeeIfRoom,
  getRecruiter,
  getEmployee,
  type Person,
} from '../db/repositories/people';
import {
  createMessage,
  getMessage,
  setMessageStatus,
  messagesNeedingFollowup,
  recordFollowup,
  countSentFollowups,
  type Message,
} from '../db/repositories/messages';
import { createApproval } from '../db/repositories/approvals';
import { incrementCounter, withinDailyCap } from '../db/repositories/counters';
import {
  discoverRecruiters,
  discoverEmployees,
  sendConnectionRequest,
  sendDirectMessage,
} from '../platforms/linkedin';
import { recruiterMessage, referralMessage, followupMessage } from '../ai/messages';
import { audit } from '../utils/logger';
import {
  sendApprovalCard,
  sendNotification,
  notifyRecruiterContacted,
  notifyReferralRequested,
} from '../notify';

type TargetType = 'recruiter' | 'employee';

const capColumn = (t: TargetType) => (t === 'recruiter' ? 'recruiter_msgs' : 'employee_msgs');

/** Drafts a message for a person and either sends it or requests approval. */
async function draftAndGate(
  targetType: TargetType,
  person: Person,
  job: { id: number; title: string; company_name: string | null; jd_text: string | null },
): Promise<void> {
  // Respect daily caps before doing anything.
  if (!(await withinDailyCap('connection_requests')) || !(await withinDailyCap(capColumn(targetType)))) {
    await audit({ scope: 'outreach', action: 'cap_reached', refType: targetType, refId: person.id });
    return;
  }

  const company = job.company_name ?? person.company_name ?? 'the company';
  const body =
    targetType === 'recruiter'
      ? await recruiterMessage({
          recruiterName: person.name,
          companyName: company,
          role: job.title,
          jdText: job.jd_text ?? undefined,
        })
      : await referralMessage({
          employeeName: person.name,
          employeeRole: person.role ?? 'Engineer',
          companyName: company,
          role: job.title,
        });

  const message = await createMessage({
    targetType,
    targetId: person.id,
    jobId: job.id,
    body,
    status: env.AUTO_MESSAGE ? 'draft' : 'needs_approval',
  });

  if (env.AUTO_MESSAGE) {
    await sendApprovedMessage(message.id);
    return;
  }

  const approval = await createApproval({
    kind: 'message',
    refId: message.id,
    summary: `${targetType === 'recruiter' ? 'Recruiter msg' : 'Referral'}: ${person.name} @ ${company}`,
    payload: { messageId: message.id, targetType, personId: person.id },
  });
  await sendApprovalCard(
    approval.id,
    [
      `**${targetType === 'recruiter' ? 'Connect with recruiter?' : 'Ask for referral?'}**`,
      `${person.name}${person.role ? ` — ${person.role}` : ''}`,
      `Company: ${company} | Role: ${job.title}`,
      person.linkedin_url ? person.linkedin_url : '',
      `\n**Note**\n${body}`,
    ]
      .filter(Boolean)
      .join('\n'),
  );
}

/** Discovers people for one job and drafts/gates outreach to each. */
export async function runOutreachForJob(jobId: number): Promise<void> {
  const job = await getJob(jobId);
  if (!job) return;
  const company = job.company_name ?? 'Unknown';

  // Recruiters
  const recruiters = await discoverRecruiters({ companyName: company });
  for (const r of recruiters) {
    const stored = await insertRecruiterIfNew({
      companyId: job.company_id,
      companyName: company,
      name: r.name,
      role: r.role,
      linkedinUrl: r.linkedinUrl,
      sourceJobId: job.id,
    });
    if (stored) await draftAndGate('recruiter', stored, job);
  }

  // Employees (referrals) — capped per company by the repo.
  const employees = await discoverEmployees({ companyName: company }, env.MAX_EMPLOYEES_PER_COMPANY);
  for (const e of employees) {
    const stored = await insertEmployeeIfRoom({
      companyId: job.company_id,
      companyName: company,
      name: e.name,
      role: e.role,
      linkedinUrl: e.linkedinUrl,
      sourceJobId: job.id,
    });
    if (stored) await draftAndGate('employee', stored, job);
  }

  await audit({ scope: 'outreach', action: 'job_processed', refType: 'job', refId: job.id });
}

/** Per-run sweep: process a few jobs that still need outreach. */
export async function runOutreach(maxJobs = 3): Promise<{ jobs: number }> {
  const jobs = await listJobsNeedingOutreach(maxJobs);
  for (const job of jobs) await runOutreachForJob(job.id);
  return { jobs: jobs.length };
}

/** Executes an approved outreach message (connection request + note). */
export async function sendApprovedMessage(messageId: number): Promise<void> {
  const message = await getMessage(messageId);
  if (!message || message.status === 'sent') return;
  const targetType = message.target_type;
  const person =
    targetType === 'recruiter' ? await getRecruiter(message.target_id) : await getEmployee(message.target_id);
  if (!person || !person.linkedin_url) {
    await setMessageStatus(messageId, 'failed');
    return;
  }
  if (!(await withinDailyCap('connection_requests')) || !(await withinDailyCap(capColumn(targetType)))) {
    await audit({ scope: 'outreach', action: 'cap_reached_send', refType: 'message', refId: messageId });
    return;
  }

  const res = await sendConnectionRequest(person.linkedin_url, message.body);
  if (res.sent) {
    await setMessageStatus(messageId, 'sent', true);
    await incrementCounter('connection_requests');
    await incrementCounter(capColumn(targetType));
    const company = person.company_name ?? 'company';
    if (targetType === 'recruiter') await notifyRecruiterContacted(person.name, company);
    else await notifyReferralRequested(person.name, company);
    await audit({ scope: 'outreach', action: 'sent', refType: 'message', refId: messageId });
  } else {
    await setMessageStatus(messageId, 'failed');
    await audit({
      scope: 'outreach',
      action: 'send_failed',
      refType: 'message',
      refId: messageId,
      message: res.reason,
    });
  }
}

export async function rejectMessage(messageId: number): Promise<void> {
  await setMessageStatus(messageId, 'skipped');
}

/** Daily follow-up sweep: 3-day no-reply → up to 2 nudges, then stop. */
export async function runFollowups(): Promise<{ candidates: number; sent: number }> {
  const due = await messagesNeedingFollowup(3);
  let sent = 0;

  for (const m of due as Message[]) {
    const person =
      m.target_type === 'recruiter' ? await getRecruiter(m.target_id) : await getEmployee(m.target_id);
    if (!person || !person.linkedin_url) continue;

    // sequence = existing sent followups + 1 (query already excludes those with 2 sent)
    const seq = (await countSentFollowups(m.id)) + 1;
    const body = await followupMessage({
      targetName: person.name,
      companyName: person.company_name ?? 'company',
      role: 'the role',
      sequenceNo: seq,
      originalIntent: m.target_type === 'recruiter' ? 'recruiter' : 'referral',
    });

    if (env.AUTO_MESSAGE) {
      const res = await sendDirectMessage(person.linkedin_url, body);
      if (res.sent) {
        await recordFollowup(m.id, seq, body);
        sent++;
      }
    } else {
      await sendNotification(`🔔 **Follow-up draft** for ${person.name}\n${body}`);
    }
  }
  return { candidates: due.length, sent };
}
