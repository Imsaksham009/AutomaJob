/** Recruiter + employee discovery storage (used by Phase-2 outreach). */
import { query, one } from '../client';
import { env } from '../../config/env';

export interface Person {
  id: number;
  company_id: number | null;
  company_name: string | null;
  name: string;
  role: string | null;
  linkedin_url: string | null;
  source_job_id: number | null;
  status: string;
  created_at: string;
}

export interface ScrapedPerson {
  companyId?: number | null;
  companyName?: string;
  name: string;
  role?: string;
  linkedinUrl?: string;
  sourceJobId?: number | null;
}

export async function insertRecruiterIfNew(p: ScrapedPerson): Promise<Person | null> {
  return one<Person>(
    `INSERT INTO recruiters (company_id, company_name, name, role, linkedin_url, source_job_id)
     VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (linkedin_url) DO NOTHING
     RETURNING *`,
    [p.companyId ?? null, p.companyName ?? null, p.name, p.role ?? null, p.linkedinUrl ?? null, p.sourceJobId ?? null],
  );
}

export async function countEmployeesForCompany(companyId: number): Promise<number> {
  const row = await one<{ count: string }>(
    `SELECT COUNT(*)::int AS count FROM employees WHERE company_id = $1`,
    [companyId],
  );
  return Number(row?.count ?? 0);
}

/** Respects MAX_EMPLOYEES_PER_COMPANY before inserting. */
export async function insertEmployeeIfRoom(p: ScrapedPerson): Promise<Person | null> {
  if (p.companyId != null) {
    const existing = await countEmployeesForCompany(p.companyId);
    if (existing >= env.MAX_EMPLOYEES_PER_COMPANY) return null;
  }
  return one<Person>(
    `INSERT INTO employees (company_id, company_name, name, role, linkedin_url, source_job_id)
     VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (linkedin_url) DO NOTHING
     RETURNING *`,
    [p.companyId ?? null, p.companyName ?? null, p.name, p.role ?? null, p.linkedinUrl ?? null, p.sourceJobId ?? null],
  );
}

export function getRecruiter(id: number): Promise<Person | null> {
  return one<Person>(`SELECT * FROM recruiters WHERE id = $1`, [id]);
}

export function getEmployee(id: number): Promise<Person | null> {
  return one<Person>(`SELECT * FROM employees WHERE id = $1`, [id]);
}
