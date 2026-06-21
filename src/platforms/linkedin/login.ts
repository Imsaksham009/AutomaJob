/** LinkedIn login-state checks. Credential/OTP entry is done once manually via
 * `npm run login:linkedin` (scripts/login.ts). */
import { getPage } from '../../browser/context';
import { anyVisible } from '../dom';
import { LINKEDIN } from './selectors';
import { humanPause } from '../../browser/human';
import { log } from '../../utils/logger';

export async function isLoggedIn(): Promise<boolean> {
  const page = await getPage('linkedin');
  await page.goto(`${LINKEDIN.baseUrl}/feed/`, { waitUntil: 'domcontentloaded' }).catch(() => undefined);
  await humanPause(1500, 2800);
  const loggedIn = await anyVisible(page, LINKEDIN.loggedInSignal);
  log.info({ platform: 'linkedin', loggedIn }, 'checked login state');
  return loggedIn;
}

export async function openLogin(): Promise<void> {
  const page = await getPage('linkedin');
  await page.goto(LINKEDIN.loginUrl, { waitUntil: 'domcontentloaded' });
}
