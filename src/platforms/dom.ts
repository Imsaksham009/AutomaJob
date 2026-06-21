/** Small DOM helpers shared by platform scrapers (selector fallback lists). */
import type { Page, Locator } from 'playwright';

/** Returns the first locator (from a fallback list) that resolves to >=1 element. */
export async function firstMatch(
  scope: Page | Locator,
  selectors: readonly string[],
): Promise<Locator | null> {
  for (const sel of selectors) {
    const loc = scope.locator(sel).first();
    if ((await loc.count()) > 0) return loc;
  }
  return null;
}

/** Text content of the first matching selector, trimmed; '' if none. */
export async function textOf(
  scope: Page | Locator,
  selectors: readonly string[],
): Promise<string> {
  const loc = await firstMatch(scope, selectors);
  if (!loc) return '';
  return ((await loc.textContent()) ?? '').trim();
}

/** href attribute of the first matching anchor; '' if none. */
export async function hrefOf(
  scope: Page | Locator,
  selectors: readonly string[],
): Promise<string> {
  const loc = await firstMatch(scope, selectors);
  if (!loc) return '';
  return (await loc.getAttribute('href')) ?? '';
}

/** True if any selector in the list is currently visible. */
export async function anyVisible(
  scope: Page | Locator,
  selectors: readonly string[],
): Promise<boolean> {
  for (const sel of selectors) {
    if (await scope.locator(sel).first().isVisible().catch(() => false)) return true;
  }
  return false;
}
