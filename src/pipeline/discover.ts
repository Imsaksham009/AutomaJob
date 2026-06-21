/** Discovery pipeline: search a platform, filter to frontend roles, store new
 * jobs (deduped), notify. Shared core for Naukri and LinkedIn. */
import { searchNaukri } from '../platforms/naukri/search';
import { searchLinkedIn } from '../platforms/linkedin';
import { insertJobIfNew } from '../db/repositories/jobs';
import { loadProfile } from '../config/profile';
import { audit } from '../utils/logger';
import { notifyDiscoverySummary, notifyNewJob } from '../notify';
import { isRelevantTitle, DEFAULT_ROLE_FILTER, type RoleFilter } from '../platforms/relevance';
import type { ScrapedJob, Platform } from '../db/types';

export interface DiscoverResult {
  platform: Platform;
  found: number;
  relevant: number;
  filteredOut: number;
  stored: number;
}

/** Filters scraped jobs to frontend roles, stores the new ones, notifies. */
async function storeScrapedJobs(
  platform: Platform,
  scraped: ScrapedJob[],
  filter: RoleFilter,
): Promise<DiscoverResult> {
  const relevant: ScrapedJob[] = [];
  let filteredOut = 0;
  for (const job of scraped) {
    const verdict = isRelevantTitle(job.title, filter);
    if (verdict.ok) {
      relevant.push(job);
    } else {
      filteredOut++;
      await audit({
        scope: 'discover',
        action: 'filtered_out',
        message: `${job.title} — ${verdict.reason}`,
        meta: { platform, title: job.title, reason: verdict.reason },
      });
    }
  }

  let stored = 0;
  for (const job of relevant) {
    const { job: row, inserted } = await insertJobIfNew(job);
    if (inserted) {
      stored++;
      await notifyNewJob({ title: row.title, companyName: row.company_name ?? undefined });
    }
  }

  await audit({
    scope: 'discover',
    action: platform,
    message: `found ${scraped.length}, relevant ${relevant.length}, stored ${stored}`,
    meta: { platform, found: scraped.length, relevant: relevant.length, filteredOut, stored },
  });
  await notifyDiscoverySummary(scraped.length, stored);
  return { platform, found: scraped.length, relevant: relevant.length, filteredOut, stored };
}

export async function discoverNaukri(): Promise<DiscoverResult> {
  const profile = loadProfile();
  const filter = profile.roleFilter ?? DEFAULT_ROLE_FILTER;
  const scraped = await searchNaukri(profile.searchTerms, {
    locations: profile.preferences.preferredLocations,
    minExp: profile.preferences.minExperienceYears,
    maxExp: profile.preferences.maxExperienceYears,
    jobAgeDays: 1,
    maxPerTerm: 25,
  });
  return storeScrapedJobs('naukri', scraped, filter);
}

export async function discoverLinkedIn(): Promise<DiscoverResult> {
  const profile = loadProfile();
  const filter = profile.roleFilter ?? DEFAULT_ROLE_FILTER;
  const scraped = await searchLinkedIn(profile.searchTerms, {
    location: 'India',
    easyApplyOnly: true, // spec: LinkedIn apply is Easy Apply only
    jobAgeSeconds: 86400, // newly posted (24h)
    experienceLevels: ['2', '3', '4'], // entry / associate / mid-senior
    remote: false,
    maxPerTerm: 25,
  });
  return storeScrapedJobs('linkedin', scraped, filter);
}
