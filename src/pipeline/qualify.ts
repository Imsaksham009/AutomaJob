/**
 * Qualification pipeline: score `new` jobs with Gemini. Enriches sparse JDs by
 * reading the full job page first, then gates on MATCH_SCORE_THRESHOLD.
 */
import { env } from '../config/env';
import { listJobsByStatus, saveJobScore } from '../db/repositories/jobs';
import { readJobDescription } from '../platforms/naukri/apply';
import { scoreJob } from '../ai/scoreJob';
import { audit } from '../utils/logger';

export interface QualifyResult {
  scored: number;
  qualified: number;
  skipped: number;
}

export async function qualifyNew(limit = 25): Promise<QualifyResult> {
  const jobs = await listJobsByStatus('new', limit);
  let qualified = 0;
  let skipped = 0;

  for (const job of jobs) {
    // Enrich JD when the search card text was thin.
    let jd = job.jd_text ?? '';
    if (jd.length < 200 && job.url && job.platform === 'naukri') {
      jd = (await readJobDescription(job.url)) || jd;
    }

    const score = await scoreJob({
      title: job.title,
      companyName: job.company_name ?? undefined,
      location: job.location ?? undefined,
      jdText: jd,
    });

    const passed = score.matchScore >= env.MATCH_SCORE_THRESHOLD;
    await saveJobScore(job.id, {
      matchScore: score.matchScore,
      matchingSkills: score.matchingSkills,
      missingSkills: score.missingSkills,
      recommendation: score.recommendation,
      status: passed ? 'qualified' : 'skipped',
    });
    passed ? qualified++ : skipped++;

    await audit({
      scope: 'qualify',
      action: passed ? 'qualified' : 'skipped',
      refType: 'job',
      refId: job.id,
      message: `${job.title} — score ${score.matchScore}`,
      meta: { score: score.matchScore, missing: score.missingSkills },
    });
  }

  return { scored: jobs.length, qualified, skipped };
}
