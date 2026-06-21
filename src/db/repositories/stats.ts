import { one } from '../client';

export interface DailySummary {
  jobsFound: number;
  applied: number;
  qualified: number;
  recruitersContacted: number;
  referralsRequested: number;
}

/** Aggregates today's activity for the Telegram daily summary. */
export async function getDailySummary(): Promise<DailySummary> {
  const row = await one<Record<string, string>>(
    `SELECT
       (SELECT COUNT(*) FROM jobs WHERE seen_at::date = CURRENT_DATE)                            AS jobs_found,
       (SELECT COUNT(*) FROM jobs WHERE status = 'qualified' AND seen_at::date = CURRENT_DATE)   AS qualified,
       (SELECT COUNT(*) FROM applications WHERE status = 'submitted'
          AND submitted_at::date = CURRENT_DATE)                                                 AS applied,
       (SELECT COUNT(*) FROM messages WHERE target_type = 'recruiter' AND status = 'sent'
          AND sent_at::date = CURRENT_DATE)                                                      AS recruiters_contacted,
       (SELECT COUNT(*) FROM messages WHERE target_type = 'employee' AND status = 'sent'
          AND sent_at::date = CURRENT_DATE)                                                      AS referrals_requested`,
  );
  return {
    jobsFound: Number(row?.jobs_found ?? 0),
    qualified: Number(row?.qualified ?? 0),
    applied: Number(row?.applied ?? 0),
    recruitersContacted: Number(row?.recruiters_contacted ?? 0),
    referralsRequested: Number(row?.referrals_requested ?? 0),
  };
}
