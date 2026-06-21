/**
 * Naukri search + scraping. Builds a freshness-sorted, filtered search URL per
 * term, scrolls the results, and extracts job cards into ScrapedJob records.
 */
import { getPage } from '../../browser/context';
import { throttle } from '../../browser/rateLimiter';
import { humanScroll, humanPause } from '../../browser/human';
import { firstMatch } from '../dom';
import { uniqueBy } from '../../utils/dedupe';
import { log } from '../../utils/logger';
import type { ScrapedJob } from '../../db/types';
import { NAUKRI } from './selectors';

export interface NaukriSearchOptions {
  locations: string[]; // e.g. ['Bangalore', 'Gurgaon', 'Remote']
  minExp: number; // years
  maxExp: number;
  jobAgeDays: number; // newly-posted window, e.g. 1
  maxPerTerm: number;
}

/** Builds a Naukri SRP URL for a search term + filters. */
export function buildSearchUrl(term: string, opts: NaukriSearchOptions): string {
  const slug = term.toLowerCase().trim().replace(/\s+/g, '-');
  const locSlug = opts.locations[0]?.toLowerCase().replace(/\s+/g, '-') ?? '';
  const params = new URLSearchParams({
    k: term,
    nignbevent_src: 'jobsearchDeskGNB',
    experience: String(opts.minExp),
    jobAge: String(opts.jobAgeDays),
    sort: 'f', // freshness — newest first
  });
  if (opts.locations.length) params.set('l', opts.locations.join(', '));
  const path = locSlug ? `${slug}-jobs-in-${locSlug}` : `${slug}-jobs`;
  return `${NAUKRI.baseUrl}/${path}?${params.toString()}`;
}

/** Extracts the Naukri job id from a job-listing href. */
function extractJobId(href: string): string {
  // .../job-listings-...-<jobId>?src=... — take the last hyphen token before any '?'
  const clean = href.split('?')[0];
  const tail = clean.split('-').pop() ?? clean;
  return tail || href;
}

/** Searches one term and returns scraped (not yet persisted) jobs. */
export async function searchTerm(
  term: string,
  opts: NaukriSearchOptions,
): Promise<ScrapedJob[]> {
  await throttle('naukri:search', 6000);
  const page = await getPage('naukri');
  const url = buildSearchUrl(term, opts);
  log.info({ term, url }, 'naukri search');

  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await humanPause(2000, 3500);

  await humanScroll(page, 5);

  // Find which card selector this layout uses, then resolve all matching cards.
  let matchedSelector = '';
  for (const sel of NAUKRI.jobCard) {
    if ((await page.locator(sel).count()) > 0) {
      matchedSelector = sel;
      break;
    }
  }
  if (!matchedSelector) {
    log.warn({ term }, 'no job cards found (layout change or no results)');
    return [];
  }
  const cards = page.locator(matchedSelector);
  const count = Math.min(await cards.count(), opts.maxPerTerm);

  const jobs: ScrapedJob[] = [];
  for (let i = 0; i < count; i++) {
    const card = cards.nth(i);
    try {
      const titleLoc = await firstMatch(card, NAUKRI.cardTitle);
      if (!titleLoc) continue;
      const title = ((await titleLoc.textContent()) ?? '').trim();
      const href = (await titleLoc.getAttribute('href')) ?? '';
      if (!href) continue;

      const companyLoc = await firstMatch(card, NAUKRI.cardCompany);
      const locLoc = await firstMatch(card, NAUKRI.cardLocation);
      const expLoc = await firstMatch(card, NAUKRI.cardExperience);
      const descLoc = await firstMatch(card, NAUKRI.cardDescription);

      jobs.push({
        platform: 'naukri',
        externalJobId: extractJobId(href),
        title,
        url: href.startsWith('http') ? href : `${NAUKRI.baseUrl}${href}`,
        companyName: companyLoc ? ((await companyLoc.textContent()) ?? '').trim() : 'Unknown',
        location: locLoc ? ((await locLoc.textContent()) ?? '').trim() : undefined,
        experience: expLoc ? ((await expLoc.textContent()) ?? '').trim() : undefined,
        jdText: descLoc ? ((await descLoc.textContent()) ?? '').trim() : undefined,
        applyType: 'unknown',
      });
    } catch (err) {
      log.warn({ err, i }, 'failed to parse a job card');
    }
  }
  return uniqueBy(jobs, (j) => `${j.platform}:${j.externalJobId}`);
}

/** Searches every term and returns a combined, de-duplicated list. */
export async function searchNaukri(
  terms: string[],
  opts: NaukriSearchOptions,
): Promise<ScrapedJob[]> {
  const all: ScrapedJob[] = [];
  for (const term of terms) {
    const found = await searchTerm(term, opts);
    all.push(...found);
  }
  return uniqueBy(all, (j) => `${j.platform}:${j.externalJobId}`);
}
