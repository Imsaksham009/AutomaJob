/**
 * One-time interactive login seeder. Opens a real headful browser so you can log
 * in (including OTP/2FA) by hand. The session is saved in the persistent context
 * under SESSIONS_DIR and reused by the agent afterwards.
 *
 *   npm run login:naukri
 *   npm run login:linkedin   (Phase 2)
 *
 * Keep the browser open until you've fully logged in, then press Enter here.
 */
import 'dotenv/config';
import { getPage, closeAllContexts } from '../src/browser/context';
import { NAUKRI } from '../src/platforms/naukri/selectors';
import { LINKEDIN } from '../src/platforms/linkedin/selectors';

async function main() {
  const platform = (process.argv[2] ?? 'naukri') as 'naukri' | 'linkedin';
  const loginUrl = platform === 'linkedin' ? LINKEDIN.loginUrl : NAUKRI.loginUrl;

  console.log(`\nOpening ${platform} login page…`);
  console.log('Log in fully in the browser window (handle any OTP/2FA).');
  console.log('When your profile/home page is loaded, come back here and press Enter.\n');

  const page = await getPage(platform);
  await page.goto(loginUrl, { waitUntil: 'domcontentloaded' });

  await new Promise<void>((resolve) => {
    process.stdin.resume();
    process.stdin.once('data', () => resolve());
  });

  console.log('Saving session and closing browser…');
  await closeAllContexts();
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
