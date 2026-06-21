/**
 * Persistent browser context per platform. Login cookies live on disk under
 * SESSIONS_DIR so we log in once and reuse the session. Uses a real Chrome
 * channel, headful by default, with a light stealth plugin.
 */
import { join, resolve } from 'node:path';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-extra';
import stealth from 'puppeteer-extra-plugin-stealth';
import type { BrowserContext, Page } from 'playwright';
import { env } from '../config/env';
import { log } from '../utils/logger';

// playwright-extra accepts puppeteer-extra stealth plugins.
chromium.use(stealth());

export type PlatformName = 'naukri' | 'linkedin';

const contexts = new Map<PlatformName, BrowserContext>();

function userDataDir(platform: PlatformName): string {
  const dir = resolve(process.cwd(), env.SESSIONS_DIR, platform);
  mkdirSync(dir, { recursive: true });
  return dir;
}

/** Opens (or reuses) the persistent context for a platform. */
export async function getContext(platform: PlatformName): Promise<BrowserContext> {
  const existing = contexts.get(platform);
  if (existing) return existing;

  log.info({ platform }, 'launching persistent browser context');

  // Pick the browser binary: explicit executable path > channel > bundled Chromium.
  const launchOpts: Parameters<typeof chromium.launchPersistentContext>[1] = {
    headless: env.HEADLESS,
    viewport: { width: 1366, height: 768 },
    locale: 'en-IN',
    timezoneId: 'Asia/Kolkata',
    args: ['--disable-blink-features=AutomationControlled'],
  };
  if (env.BROWSER_EXECUTABLE_PATH) {
    launchOpts.executablePath = env.BROWSER_EXECUTABLE_PATH;
  } else if (env.BROWSER_CHANNEL) {
    launchOpts.channel = env.BROWSER_CHANNEL;
  }

  const ctx = await chromium.launchPersistentContext(userDataDir(platform), launchOpts);

  contexts.set(platform, ctx);
  return ctx;
}

/** Returns a fresh page (reusing the first existing one if present). */
export async function getPage(platform: PlatformName): Promise<Page> {
  const ctx = await getContext(platform);
  const pages = ctx.pages();
  return pages.length ? pages[0] : await ctx.newPage();
}

export async function closeContext(platform: PlatformName): Promise<void> {
  const ctx = contexts.get(platform);
  if (ctx) {
    await ctx.close();
    contexts.delete(platform);
  }
}

export async function closeAllContexts(): Promise<void> {
  for (const platform of contexts.keys()) {
    await closeContext(platform);
  }
}
