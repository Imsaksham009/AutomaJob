/**
 * LinkedIn automation.
 *
 * Implemented: login-state check, job search/scraping, Easy Apply (best-effort).
 * Phase 2 (still stubbed): recruiter/employee discovery + messaging.
 */
export { isLoggedIn, openLogin } from './login';
export { searchLinkedIn, buildSearchUrl, type LinkedInSearchOptions } from './search';
export { easyApply, type ApplyResult } from './apply';
export {
  discoverRecruiters,
  discoverEmployees,
  sendConnectionRequest,
  sendDirectMessage,
} from './people';
