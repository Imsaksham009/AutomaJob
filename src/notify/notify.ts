/** Typed notification helpers for the events the spec lists (Discord markdown). */
import { sendNotification } from './discord';
import type { DailySummary } from '../db/repositories/stats';

export function notifyNewJob(job: { title: string; companyName?: string; matchScore?: number }) {
  return sendNotification(
    `🆕 **New Job Found**\n${job.title}${job.companyName ? ` @ ${job.companyName}` : ''}${
      job.matchScore != null ? `\nMatch: ${job.matchScore}` : ''
    }`,
  );
}

export function notifyApplied(job: { title: string; companyName?: string }) {
  return sendNotification(
    `✅ **Applied**\n${job.title}${job.companyName ? ` @ ${job.companyName}` : ''}`,
  );
}

export function notifyRecruiterContacted(name: string, companyName: string) {
  return sendNotification(`📨 **Recruiter Contacted**\n${name} @ ${companyName}`);
}

export function notifyReferralRequested(name: string, companyName: string) {
  return sendNotification(`🤝 **Referral Requested**\n${name} @ ${companyName}`);
}

export function notifyInterviewScheduled(detail: string) {
  return sendNotification(`📅 **Interview Scheduled**\n${detail}`);
}

export function notifyDiscoverySummary(found: number, stored: number) {
  return sendNotification(`🔎 **Naukri scan complete**\nFound: ${found}\nNew stored: ${stored}`);
}

export function notifyDailySummary(s: DailySummary) {
  return sendNotification(
    [
      '📊 **Daily Summary**',
      `Jobs Found: ${s.jobsFound}`,
      `Qualified: ${s.qualified}`,
      `Applied: ${s.applied}`,
      `Recruiters Contacted: ${s.recruitersContacted}`,
      `Referral Requests Sent: ${s.referralsRequested}`,
    ].join('\n'),
  );
}
