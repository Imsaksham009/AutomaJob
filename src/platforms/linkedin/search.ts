/**
 * LinkedIn job search + scraping. Builds an Easy-Apply-filtered, freshness-sorted
 * search URL per term, scrolls the lazy-loaded results list, and extracts cards.
 */
import { getPage } from '../../browser/context';
import { throttle } from '../../browser/rateLimiter';
import { humanPause } from '../../browser/human';
import { firstMatch } from '../dom';
import { uniqueBy } from '../../utils/dedupe';
import { log } from '../../utils/logger';
import type { ScrapedJob } from '../../db/types';
import { LINKEDIN } from './selectors';

export interface LinkedInSearchOptions {
  location: string; // e.g. 'India'
  easyApplyOnly: boolean; // f_AL
  jobAgeSeconds: number; // f_TPR, e.g. 86400 = 24h
  experienceLevels: string[]; // f_E codes: 2 entry, 3 associate, 4 mid-senior
  remote: boolean; // include remote (f_WT=2)
  maxPerTerm: number;
}

/** Builds a LinkedIn jobs search URL for a term + filters. */
export function buildSearchUrl(term: string, opts: LinkedInSearchOptions): string {
  const params = new URLSearchParams({
    keywords: term,
    location: opts.location,
    f_TPR: `r${opts.jobAgeSeconds}`,
    sortBy: 'DD', // date, newest first
  });
  if (opts.easyApplyOnly) params.set('f_AL', 'true');
  if (opts.experienceLevels.length) params.set('f_E', opts.experienceLevels.join(','));
  if (opts.remote) params.set('f_WT', '2');
  return `${LINKEDIN.jobsSearchUrl}?${params.toString()}`;
}

/** Extracts the numeric LinkedIn job id from a card or href. */
function jobIdFromHref(href: string): string {
  const m = href.match(/\/jobs\/view\/(\d+)/);
  return m ? m[1] : href.split('?')[0];
}

/** Scrolls the results list to trigger LinkedIn's lazy loading. */
async function scrollResults(page: Awaited<ReturnType<typeof getPage>>): Promise<void> {
  const list = await firstMatch(page, LINKEDIN.resultsList);
  for (let i = 0; i < 6; i++) {
    if (list) {
      await list.evaluate((el) => el.scrollBy(0, 600)).catch(() => undefined);
    } else {
      await page.mouse.wheel(0, 600);
    }
    await humanPause(600, 1400);
  }
}

export async function searchTerm(
  term: string,
  opts: LinkedInSearchOptions,
): Promise<ScrapedJob[]> {
  await throttle('linkedin:search', 8000);
  const page = await getPage('linkedin');
  const url = buildSearchUrl(term, opts);
  log.info({ term, url }, 'linkedin search');

  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await humanPause(2500, 4000);
  await scrollResults(page);

  let matchedSelector = '';
  for (const sel of LINKEDIN.jobCard) {
    if ((await page.locator(sel).count()) > 0) {
      matchedSelector = sel;
      break;
    }
  }
  if (!matchedSelector) {
    log.warn({ term }, 'no linkedin job cards (logged out, layout change, or no results)');
    return [];
  }

  const cards = page.locator(matchedSelector);
  const count = Math.min(await cards.count(), opts.maxPerTerm);
  const jobs: ScrapedJob[] = [];

  for (let i = 0; i < count; i++) {
    const card = cards.nth(i);
    try {
      const linkLoc = await firstMatch(card, LINKEDIN.cardLink);
      if (!linkLoc) continue;
      const href = (await linkLoc.getAttribute('href')) ?? '';
      // Title comes from the link's aria-label or text (LinkedIn duplicates it visually-hidden).
      const ariaTitle = (await linkLoc.getAttribute('aria-label')) ?? '';
      const title = (ariaTitle || (await linkLoc.textContent()) || '').trim();
      if (!title || !href) continue;

      const dataId = (await card.getAttribute('data-occludable-job-id')) ?? '';
      const companyLoc = await firstMatch(card, LINKEDIN.cardCompany);
      const locLoc = await firstMatch(card, LINKEDIN.cardLocation);

      jobs.push({
        platform: 'linkedin',
        externalJobId: dataId || jobIdFromHref(href),
        title,
        url: href.startsWith('http') ? href.split('?')[0] : `${LINKEDIN.baseUrl}${href.split('?')[0]}`,
        companyName: companyLoc ? ((await companyLoc.textContent()) ?? '').trim() : 'Unknown',
        location: locLoc ? ((await locLoc.textContent()) ?? '').trim() : undefined,
        applyType: opts.easyApplyOnly ? 'easy' : 'unknown',
      });
    } catch (err) {
      log.warn({ err, i }, 'failed to parse a linkedin job card');
    }
  }
  return uniqueBy(jobs, (j) => `${j.platform}:${j.externalJobId}`);
}

export async function searchLinkedIn(
  terms: string[],
  opts: LinkedInSearchOptions,
): Promise<ScrapedJob[]> {
  const all: ScrapedJob[] = [];
  for (const term of terms) {
    all.push(...(await searchTerm(term, opts)));
  }
  return uniqueBy(all, (j) => `${j.platform}:${j.externalJobId}`);
}
