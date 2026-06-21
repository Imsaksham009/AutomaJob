/**
 * Title-based relevance filter. Naukri keyword search matches the whole JD, so
 * Java/.NET/backend/full-stack roles that merely *mention* React leak in. We keep
 * only jobs whose TITLE looks like a pure frontend role and drop the rest before
 * they're stored or scored.
 *
 * Tunable via `roleFilter` in config/profile.json.
 */

export interface RoleFilter {
  /** Title must contain at least one of these (when strictTitle = true). */
  includeAny: string[];
  /** Title containing any of these is dropped outright. */
  excludeAny: string[];
  /** Require a frontend signal in the title (true = strictest, fewest results). */
  strictTitle: boolean;
}

export const DEFAULT_ROLE_FILTER: RoleFilter = {
  strictTitle: true,
  includeAny: [
    'frontend', 'front end', 'front-end', 'fe developer',
    'react', 'reactjs', 'react.js', 'react native',
    'ui developer', 'ui engineer', 'ui/ux', 'web developer',
    'javascript', 'typescript', 'next.js', 'nextjs', 'angular', 'vue',
  ],
  excludeAny: [
    'java', 'backend', 'back end', 'back-end', 'fullstack', 'full stack', 'full-stack',
    '.net', 'dotnet', 'python', 'php', 'golang', 'ruby', 'scala', 'c++', 'c#',
    'node', 'nodejs', 'node.js', 'spring', 'devops', 'sre', 'sdet', 'qa',
    'tester', 'android', 'ios', 'flutter', 'data engineer', 'data scientist',
    'ml ', 'machine learning', 'embedded', 'wordpress', 'salesforce', 'sap',
    'manager', 'lead', 'principal', 'architect', 'director', 'intern',
  ],
};

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Matches a term in text. Pure-alphabetic terms use word boundaries (so "java"
 * does NOT match "javascript", "ml" does NOT match "html"); terms with spaces or
 * punctuation fall back to substring.
 */
function matches(text: string, term: string): boolean {
  const t = term.toLowerCase().trim();
  if (/^[a-z]+$/.test(t)) return new RegExp(`\\b${t}\\b`).test(text);
  return text.includes(t);
}

export function isRelevantTitle(
  title: string,
  filter: RoleFilter = DEFAULT_ROLE_FILTER,
): { ok: boolean; reason?: string } {
  const t = (title || '').toLowerCase();

  const excluded = filter.excludeAny.find((term) => matches(t, term));
  if (excluded) return { ok: false, reason: `title contains "${excluded.trim()}"` };

  if (filter.strictTitle) {
    const included = filter.includeAny.some((term) => matches(t, term));
    if (!included) return { ok: false, reason: 'no frontend signal in title' };
  }
  return { ok: true };
}
