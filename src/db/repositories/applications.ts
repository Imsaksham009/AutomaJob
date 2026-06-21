import { query, one } from '../client';
import type { Application, ApplicationStatus } from '../types';

/** Creates (or returns existing) application row for a job. */
export async function ensureApplication(
  jobId: number,
  applyType: string,
  status: ApplicationStatus = 'pending',
): Promise<Application> {
  const row = await one<Application>(
    `INSERT INTO applications (job_id, apply_type, status)
     VALUES ($1,$2,$3)
     ON CONFLICT (job_id) DO UPDATE SET apply_type = EXCLUDED.apply_type
     RETURNING *`,
    [jobId, applyType, status],
  );
  return row as Application;
}

export function getApplication(id: number): Promise<Application | null> {
  return one<Application>(`SELECT * FROM applications WHERE id = $1`, [id]);
}

export async function setApplicationStatus(
  id: number,
  status: ApplicationStatus,
  extra: { skipReason?: string; error?: string; submitted?: boolean } = {},
): Promise<void> {
  await query(
    `UPDATE applications SET
       status = $2,
       skip_reason = COALESCE($3, skip_reason),
       error = COALESCE($4, error),
       submitted_at = CASE WHEN $5 THEN now() ELSE submitted_at END
     WHERE id = $1`,
    [id, status, extra.skipReason ?? null, extra.error ?? null, extra.submitted ?? false],
  );
}

/** Stores every generated answer (audit + reuse). */
export async function saveAnswers(
  applicationId: number,
  answers: { question: string; answer: string }[],
): Promise<void> {
  for (const a of answers) {
    await query(
      `INSERT INTO answers (application_id, question, answer) VALUES ($1,$2,$3)`,
      [applicationId, a.question, a.answer],
    );
  }
}
