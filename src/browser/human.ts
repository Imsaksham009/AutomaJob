/** Light human-like behaviour helpers (delays, typing, scrolling). */
import type { Page, Locator } from 'playwright';

/** Random int in [min, max]. */
export function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/** Sleep for a randomised duration to avoid robotic timing. */
export function humanPause(minMs = 600, maxMs = 1800): Promise<void> {
  return new Promise((r) => setTimeout(r, randInt(minMs, maxMs)));
}

/** Type into a field char-by-char with small random delays. */
export async function humanType(locator: Locator, text: string): Promise<void> {
  await locator.click();
  await locator.fill('');
  for (const ch of text) {
    await locator.type(ch, { delay: randInt(40, 140) });
  }
}

/** Scroll the page in a few human-ish steps. */
export async function humanScroll(page: Page, steps = 4): Promise<void> {
  for (let i = 0; i < steps; i++) {
    await page.mouse.wheel(0, randInt(300, 700));
    await humanPause(300, 900);
  }
}
