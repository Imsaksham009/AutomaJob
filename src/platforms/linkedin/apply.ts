/**
 * LinkedIn Easy Apply (best-effort). Opens a job, and:
 *   - no Easy Apply button (external company site) → skip + store reason
 *   - Easy Apply → opens the modal, answers visible questions via Gemini, and
 *     steps Next → Review → Submit. In dryRun (approval mode) it stops before
 *     submitting and discards the draft.
 *
 * LinkedIn Easy Apply forms vary a lot; this handles the common text-question +
 * multi-step case and bails safely (needsHuman) when unsure.
 */
import type { Page, Locator } from 'playwright';
import { getPage } from '../../browser/context';
import { throttle } from '../../browser/rateLimiter';
import { humanPause, humanType } from '../../browser/human';
import { firstMatch, anyVisible } from '../dom';
import { answerQuestions } from '../../ai/answerQuestions';
import { log } from '../../utils/logger';
import type { ApplyType } from '../../db/types';
import { LINKEDIN } from './selectors';

export interface ApplyResult {
  applyType: ApplyType;
  applied: boolean;
  skipReason?: string;
  error?: string;
  answers: { question: string; answer: string }[];
  needsHuman: boolean;
}

const MAX_STEPS = 6;

/** Reads visible question labels in the current modal step. */
async function readModalQuestions(page: Page): Promise<string[]> {
  const out: string[] = [];
  for (const sel of LINKEDIN.modalLabel) {
    const loc = page.locator(sel);
    const n = await loc.count();
    for (let i = 0; i < n; i++) {
      const t = ((await loc.nth(i).textContent()) ?? '').trim();
      if (t) out.push(t);
    }
    if (out.length) break;
  }
  return out;
}

/** Fills visible text inputs in order with the provided answers. */
async function fillModalText(page: Page, answers: string[]): Promise<void> {
  const inputs = page.locator(LINKEDIN.modalTextInput.join(', '));
  const n = Math.min(await inputs.count(), answers.length);
  for (let i = 0; i < n; i++) {
    await humanType(inputs.nth(i) as Locator, answers[i]);
    await humanPause();
  }
}

async function clickFirst(page: Page, selectors: readonly string[]): Promise<boolean> {
  const loc = await firstMatch(page, selectors);
  if (loc && (await loc.isEnabled().catch(() => false))) {
    await loc.click();
    await humanPause(800, 1600);
    return true;
  }
  return false;
}

/** Closes and discards an in-progress Easy Apply draft. */
async function discardModal(page: Page): Promise<void> {
  await clickFirst(page, LINKEDIN.modalDismiss);
  await humanPause(500, 1000);
  await clickFirst(page, LINKEDIN.modalDiscard);
}

export async function easyApply(
  job: { url: string; title: string; companyName?: string },
  opts: { dryRun: boolean },
): Promise<ApplyResult> {
  await throttle('linkedin:apply', 9000);
  const page = await getPage('linkedin');
  const result: ApplyResult = { applyType: 'unknown', applied: false, answers: [], needsHuman: false };

  try {
    await page.goto(job.url, { waitUntil: 'domcontentloaded' });
    await humanPause(2000, 3500);

    // External company-site application → skip.
    if (await anyVisible(page, LINKEDIN.externalApplyButton)) {
      result.applyType = 'external';
      result.skipReason = 'External company site (not Easy Apply)';
      return result;
    }
    if (!(await anyVisible(page, LINKEDIN.easyApplyButton))) {
      result.skipReason = 'No Easy Apply button (already applied or external)';
      return result;
    }

    result.applyType = 'easy';
    await clickFirst(page, LINKEDIN.easyApplyButton);

    // Walk the modal steps, answering questions along the way.
    const collected: { question: string; answer: string }[] = [];
    for (let step = 0; step < MAX_STEPS; step++) {
      if (!(await anyVisible(page, LINKEDIN.modal))) break;

      const questions = await readModalQuestions(page);
      if (questions.length) {
        const answered = await answerQuestions(questions, {
          jobTitle: job.title,
          companyName: job.companyName,
        });
        collected.push(...answered.map((a) => ({ question: a.question, answer: a.answer })));
        if (answered.some((a) => a.needsHuman)) result.needsHuman = true;
        if (!opts.dryRun) await fillModalText(page, answered.map((a) => a.answer));
      }

      if (opts.dryRun) break; // approval mode: don't submit; just gather questions

      // Submit if we can; else advance to the next step.
      if (await anyVisible(page, LINKEDIN.modalSubmit)) {
        if (result.needsHuman) break; // don't submit with unanswered/guessed fields
        await clickFirst(page, LINKEDIN.modalSubmit);
        result.applied = true;
        break;
      }
      const advanced =
        (await clickFirst(page, LINKEDIN.modalReview)) ||
        (await clickFirst(page, LINKEDIN.modalNext));
      if (!advanced) break; // stuck (unknown field type) — bail safely
    }

    result.answers = collected;

    if (opts.dryRun || (!result.applied && result.needsHuman)) {
      await discardModal(page);
      if (!result.skipReason && result.needsHuman) {
        result.skipReason = 'Some answers need human input (missing profile data)';
      }
    }
    return result;
  } catch (err) {
    result.error = err instanceof Error ? err.message : String(err);
    log.error({ err, job: job.title }, 'linkedin easy apply failed');
    await discardModal(page).catch(() => undefined);
    return result;
  }
}
