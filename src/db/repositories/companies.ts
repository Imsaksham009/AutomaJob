import { one } from '../client';
import type { Company } from '../types';

/** Insert-or-fetch a company by name; returns its id. */
export async function upsertCompany(
  name: string,
  extra: { linkedinUrl?: string; careersUrl?: string; domain?: string } = {},
): Promise<Company> {
  const row = await one<Company>(
    `INSERT INTO companies (name, linkedin_url, careers_url, domain)
     VALUES ($1,$2,$3,$4)
     ON CONFLICT (name) DO UPDATE SET
       linkedin_url = COALESCE(EXCLUDED.linkedin_url, companies.linkedin_url),
       careers_url  = COALESCE(EXCLUDED.careers_url,  companies.careers_url),
       domain       = COALESCE(EXCLUDED.domain,       companies.domain)
     RETURNING *`,
    [name, extra.linkedinUrl ?? null, extra.careersUrl ?? null, extra.domain ?? null],
  );
  return row as Company;
}
