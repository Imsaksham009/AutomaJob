/**
 * LinkedIn people discovery + outreach actions.
 *  - discoverRecruiters / discoverEmployees: scrape people search for a company
 *  - sendConnectionRequest: Connect + add a note (the pitch)
 *  - sendDirectMessage: DM a 1st-degree connection (used by follow-ups)
 *
 * Selectors live in ./selectors.ts; LinkedIn changes these often.
 */
import type { Page, Locator } from 'playwright';
import { getPage } from '../../browser/context';
import { throttle } from '../../browser/rateLimiter';
import { humanPause, humanType } from '../../browser/human';
import { firstMatch, anyVisible } from '../dom';
import { uniqueBy } from '../../utils/dedupe';
import { log } from '../../utils/logger';
import type { ScrapedPerson } from '../../db/repositories/people';
import { LINKEDIN } from './selectors';

function peopleSearchUrl(keywords: string): string {
  const params = new URLSearchParams({ keywords, origin: 'GLOBAL_SEARCH_HEADER' });
  return `${LINKEDIN.peopleSearchUrl}?${params.toString()}`;
}

/** Scrapes people-search result cards for a keyword query. */
async function searchPeople(keywords: string, limit: number): Promise<ScrapedPerson[]> {
  await throttle('linkedin:people', 8000);
  const page = await getPage('linkedin');
  await page.goto(peopleSearchUrl(keywords), { waitUntil: 'domcontentloaded' });
  await humanPause(2500, 4000);
  await page.mouse.wheel(0, 1500);
  await humanPause(1000, 2000);

  let cardSel = '';
  for (const sel of LINKEDIN.personCard) {
    if ((await page.locator(sel).count()) > 0) {
      cardSel = sel;
      break;
    }
  }
  if (!cardSel) {
    log.warn({ keywords }, 'no linkedin people cards (layout change or no results)');
    return [];
  }

  const cards = page.locator(cardSel);
  const count = Math.min(await cards.count(), limit);
  const people: ScrapedPerson[] = [];
  for (let i = 0; i < count; i++) {
    const card = cards.nth(i);
    try {
      const linkLoc = await firstMatch(card, LINKEDIN.personNameLink);
      const link = await firstMatch(card, ['a.app-aware-link', 'a[href*="/in/"]']);
      const href = link ? ((await link.getAttribute('href')) ?? '') : '';
      if (!href.includes('/in/')) continue;
      const name = (linkLoc ? (await linkLoc.textContent()) : (await link?.textContent())) ?? '';
      const headlineLoc = await firstMatch(card, LINKEDIN.personHeadline);
      people.push({
        name: name.trim().replace(/\s+/g, ' '),
        role: headlineLoc ? ((await headlineLoc.textContent()) ?? '').trim() : undefined,
        linkedinUrl: href.split('?')[0],
      });
    } catch (err) {
      log.warn({ err, i }, 'failed to parse a person card');
    }
  }
  return uniqueBy(people.filter((p) => p.name), (p) => p.linkedinUrl ?? p.name);
}

export async function discoverRecruiters(job: {
  companyName: string;
}): Promise<ScrapedPerson[]> {
  const queries = [
    `${job.companyName} recruiter`,
    `${job.companyName} talent acquisition`,
  ];
  const all: ScrapedPerson[] = [];
  for (const q of queries) all.push(...(await searchPeople(q, 3)));
  return uniqueBy(all, (p) => p.linkedinUrl ?? p.name).slice(0, 4);
}

export async function discoverEmployees(
  job: { companyName: string },
  max: number,
): Promise<ScrapedPerson[]> {
  const people = await searchPeople(`${job.companyName} frontend engineer`, max + 2);
  return people.slice(0, max);
}

/** Clicks Connect (revealing it from the More menu if needed). */
async function clickConnect(page: Page): Promise<boolean> {
  if (await anyVisible(page, LINKEDIN.connectButton)) {
    const btn = await firstMatch(page, LINKEDIN.connectButton);
    if (btn) {
      await btn.click();
      await humanPause(800, 1500);
      return true;
    }
  }
  // Sometimes Connect is hidden under "More".
  const more = await firstMatch(page, LINKEDIN.moreButton);
  if (more) {
    await more.click();
    await humanPause(600, 1200);
    const btn = await firstMatch(page, LINKEDIN.connectButton);
    if (btn) {
      await btn.click();
      await humanPause(800, 1500);
      return true;
    }
  }
  return false;
}

/**
 * Sends a connection request with a note. LinkedIn caps the note (~300 chars),
 * so it's truncated. Returns whether the invite was sent.
 */
export async function sendConnectionRequest(
  linkedinUrl: string,
  note: string,
): Promise<{ sent: boolean; reason?: string }> {
  await throttle('linkedin:connect', 12000);
  const page = await getPage('linkedin');
  try {
    await page.goto(linkedinUrl, { waitUntil: 'domcontentloaded' });
    await humanPause(2000, 3500);

    if (!(await clickConnect(page))) {
      return { sent: false, reason: 'Connect button not available (already connected/pending?)' };
    }

    // Add the note.
    const addNote = await firstMatch(page, LINKEDIN.addNoteButton);
    if (addNote) {
      await addNote.click();
      await humanPause(600, 1200);
      const textarea = await firstMatch(page, LINKEDIN.noteTextarea);
      if (textarea) await humanType(textarea as Locator, note.slice(0, 290));
    }

    const send = await firstMatch(page, LINKEDIN.sendInviteButton);
    if (!send) return { sent: false, reason: 'Send button not found' };
    await send.click();
    await humanPause(1200, 2200);
    return { sent: true };
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    log.error({ err, linkedinUrl }, 'connection request failed');
    return { sent: false, reason };
  }
}

/** DM a 1st-degree connection (best-effort; used for follow-ups). */
export async function sendDirectMessage(
  linkedinUrl: string,
  body: string,
): Promise<{ sent: boolean; reason?: string }> {
  await throttle('linkedin:message', 12000);
  const page = await getPage('linkedin');
  try {
    await page.goto(linkedinUrl, { waitUntil: 'domcontentloaded' });
    await humanPause(2000, 3500);
    const msgBtn = await firstMatch(page, LINKEDIN.messageButton);
    if (!msgBtn) return { sent: false, reason: 'Message button not available (not connected)' };
    await msgBtn.click();
    await humanPause(1000, 2000);
    const box = await firstMatch(page, LINKEDIN.messageBox);
    if (!box) return { sent: false, reason: 'Message box not found' };
    await box.click();
    await box.type(body.slice(0, 1500), { delay: 30 });
    await humanPause(600, 1200);
    const send = await firstMatch(page, LINKEDIN.messageSendButton);
    if (!send) return { sent: false, reason: 'Send button not found' };
    await send.click();
    await humanPause(1000, 1800);
    return { sent: true };
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    log.error({ err, linkedinUrl }, 'direct message failed');
    return { sent: false, reason };
  }
}
