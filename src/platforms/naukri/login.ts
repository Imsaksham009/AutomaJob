/** Naukri login-state checks. Actual credential/OTP entry is done manually
 * once via `npm run login:naukri` (handled in scripts/login.ts). */
import { getPage } from '../../browser/context';
import { anyVisible } from '../dom';
import { NAUKRI } from './selectors';
import { humanPause } from '../../browser/human';
import { log } from '../../utils/logger';

/** True if the persistent session is currently logged in to Naukri. */
export async function isLoggedIn(): Promise<boolean> {
  const page = await getPage('naukri');
  await page.goto(NAUKRI.baseUrl, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
  await humanPause(1500, 2500);
  const loggedIn = await anyVisible(page, NAUKRI.loggedInSignal);
  log.info({ platform: 'naukri', loggedIn }, 'checked login state');
  return loggedIn;
}

/** Opens the login page for manual sign-in (used by the login script). */
export async function openLogin(): Promise<void> {
  const page = await getPage('naukri');
  await page.goto(NAUKRI.loginUrl, { waitUntil: 'domcontentloaded' });
}
