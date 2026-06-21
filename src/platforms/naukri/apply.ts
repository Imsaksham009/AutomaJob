/**
 * Naukri apply flow. Opens a job, detects whether it's an on-platform apply
 * (easy/direct) or an external company-site redirect, and for on-platform jobs
 * completes the application — answering the chatbot questions via Gemini.
 */
import type { Page, Locator } from 'playwright';
import { getPage } from '../../browser/context';
import { throttle } from '../../browser/rateLimiter';
import { humanPause, humanType } from '../../browser/human';
import { firstMatch, anyVisible, textOf } from '../dom';
import { answerQuestions } from '../../ai/answerQuestions';
import { log } from '../../utils/logger';
import type { ApplyType } from '../../db/types';
import { NAUKRI } from './selectors';

export interface ApplyResult {
  applyType: ApplyType;
  applied: boolean;
  skipReason?: string;
  error?: string;
  answers: { question: string; answer: string }[];
  needsHuman: boolean;
}

/** Reads the full job description text from a job detail page. */
export async function readJobDescription(url: string): Promise<string> {
  const page = await getPage('naukri');
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await humanPause(1500, 2800);
  return textOf(page, NAUKRI.jdContainer);
}

/** Detects the apply mechanism on an already-open job page. */
async function detectApplyType(page: Page): Promise<ApplyType> {
  if (await anyVisible(page, NAUKRI.companySiteApply)) return 'external';
  if (await anyVisible(page, NAUKRI.applyButton)) return 'easy';
  return 'unknown';
}

/** Pulls the questions the chatbot is currently asking. */
async function readChatbotQuestions(page: Page): Promise<string[]> {
  const drawer = await firstMatch(page, NAUKRI.chatbotDrawer);
  if (!drawer) return [];
  const out: string[] = [];
  for (const sel of NAUKRI.chatbotQuestion) {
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

/** Answers a single chatbot prompt — clicks a matching chip if present, else types. */
async function answerChatbotStep(page: Page, answer: string): Promise<void> {
  // Prefer chip/option selection when the question is single-select.
  const chips = page.locator(NAUKRI.chatbotChips.join(', '));
  if ((await chips.count()) > 0) {
    const target = answer.toLowerCase();
    const n = await chips.count();
    for (let i = 0; i < n; i++) {
      const label = ((await chips.nth(i).textContent()) ?? '').trim().toLowerCase();
      if (label && (label.includes(target) || target.includes(label))) {
        await chips.nth(i).click();
        await humanPause();
        break;
      }
    }
  }

  const input = await firstMatch(page, NAUKRI.chatbotTextInput);
  if (input) {
    await humanType(input as Locator, answer);
    await humanPause();
  }
  const send = await firstMatch(page, NAUKRI.chatbotSend);
  if (send) {
    await send.click();
    await humanPause(1200, 2400);
  }
}

/**
 * Applies to a Naukri job.
 * @param dryRun when true (approval mode), stops before final submission but
 *               still generates answers so they can be reviewed.
 */
export async function applyToJob(
  job: { url: string; title: string; companyName?: string },
  opts: { dryRun: boolean },
): Promise<ApplyResult> {
  await throttle('naukri:apply', 8000);
  const page = await getPage('naukri');
  const result: ApplyResult = {
    applyType: 'unknown',
    applied: false,
    answers: [],
    needsHuman: false,
  };

  try {
    await page.goto(job.url, { waitUntil: 'domcontentloaded' });
    await humanPause(2000, 3500);

    result.applyType = await detectApplyType(page);

    if (result.applyType === 'external') {
      result.skipReason = 'External company career site — apply not supported';
      log.info({ job: job.title }, 'skipping external apply');
      return result;
    }
    if (result.applyType === 'unknown') {
      result.skipReason = 'Apply button not found (already applied or layout change)';
      return result;
    }

    // Click the on-platform apply button.
    const applyBtn = await firstMatch(page, NAUKRI.applyButton);
    if (applyBtn) {
      await applyBtn.click();
      await humanPause(1500, 3000);
    }

    // If a questions chatbot appears, answer it.
    const questions = await readChatbotQuestions(page);
    if (questions.length) {
      const answered = await answerQuestions(questions, {
        jobTitle: job.title,
        companyName: job.companyName,
      });
      result.answers = answered.map((a) => ({ question: a.question, answer: a.answer }));
      result.needsHuman = answered.some((a) => a.needsHuman);

      if (result.needsHuman && !opts.dryRun) {
        result.skipReason = 'Some answers need human input (missing profile data)';
        return result;
      }
      if (!opts.dryRun) {
        for (const a of answered) {
          await answerChatbotStep(page, a.answer);
        }
      }
    }

    if (opts.dryRun) {
      // Generated everything needed for review; don't submit.
      return result;
    }

    // Confirm submission succeeded.
    await humanPause(1500, 2500);
    result.applied = await anyVisible(page, NAUKRI.applySuccessToast);
    if (!result.applied) {
      // Many Naukri "easy apply" jobs submit instantly with no chatbot; assume
      // success if the apply button is gone and no error surfaced.
      result.applied = !(await anyVisible(page, NAUKRI.applyButton));
    }
    return result;
  } catch (err) {
    result.error = err instanceof Error ? err.message : String(err);
    log.error({ err, job: job.title }, 'apply failed');
    return result;
  }
}
