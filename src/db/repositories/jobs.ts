import { query, one } from '../client';
import type { Job, JobStatus, ScrapedJob } from '../types';
import { upsertCompany } from './companies';

/**
 * Inserts a scraped job if new (deduped on platform + external_job_id).
 * Returns the job row and whether it was freshly inserted.
 */
export async function insertJobIfNew(
  job: ScrapedJob,
): Promise<{ job: Job; inserted: boolean }> {
  const existing = await one<Job>(
    `SELECT * FROM jobs WHERE platform = $1 AND external_job_id = $2`,
    [job.platform, job.externalJobId],
  );
  if (existing) return { job: existing, inserted: false };

  const company = job.companyName ? await upsertCompany(job.companyName) : null;

  const row = await one<Job>(
    `INSERT INTO jobs
       (platform, external_job_id, company_id, company_name, title, location,
        experience, jd_text, url, apply_type, status, posted_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'new',$11)
     RETURNING *`,
    [
      job.platform,
      job.externalJobId,
      company?.id ?? null,
      job.companyName ?? null,
      job.title,
      job.location ?? null,
      job.experience ?? null,
      job.jdText ?? null,
      job.url ?? null,
      job.applyType ?? 'unknown',
      job.postedAt ?? null,
    ],
  );
  return { job: row as Job, inserted: true };
}

export function listJobsByStatus(status: JobStatus, limit = 50): Promise<Job[]> {
  return query<Job>(
    `SELECT * FROM jobs WHERE status = $1 ORDER BY seen_at DESC LIMIT $2`,
    [status, limit],
  );
}

export function getJob(id: number): Promise<Job | null> {
  return one<Job>(`SELECT * FROM jobs WHERE id = $1`, [id]);
}

/** Qualified/applied jobs that haven't had any outreach (no messages) yet. */
export function listJobsNeedingOutreach(limit = 3): Promise<Job[]> {
  return query<Job>(
    `SELECT * FROM jobs j
     WHERE j.status IN ('qualified', 'applied')
       AND NOT EXISTS (SELECT 1 FROM messages m WHERE m.job_id = j.id)
     ORDER BY j.match_score DESC NULLS LAST, j.seen_at DESC
     LIMIT $1`,
    [limit],
  );
}

export async function setJobStatus(id: number, status: JobStatus): Promise<void> {
  await query(`UPDATE jobs SET status = $2 WHERE id = $1`, [id, status]);
}

export async function saveJobScore(
  id: number,
  score: {
    matchScore: number;
    matchingSkills: string[];
    missingSkills: string[];
    recommendation: string;
    status: JobStatus;
  },
): Promise<void> {
  await query(
    `UPDATE jobs SET
       match_score = $2,
       matching_skills = $3,
       missing_skills = $4,
       recommendation = $5,
       status = $6
     WHERE id = $1`,
    [
      id,
      score.matchScore,
      JSON.stringify(score.matchingSkills),
      JSON.stringify(score.missingSkills),
      score.recommendation,
      score.status,
    ],
  );
}
