/** Row shapes mirroring db/schema.sql. */

export type Platform = 'naukri' | 'linkedin';
export type ApplyType = 'easy' | 'direct' | 'external' | 'unknown';
export type JobStatus = 'new' | 'qualified' | 'skipped' | 'applied' | 'failed';
export type ApplicationStatus =
  | 'pending'
  | 'needs_approval'
  | 'submitted'
  | 'skipped'
  | 'failed';

export interface Company {
  id: number;
  name: string;
  domain: string | null;
  linkedin_url: string | null;
  careers_url: string | null;
  created_at: string;
}

export interface Job {
  id: number;
  platform: Platform;
  external_job_id: string;
  company_id: number | null;
  company_name: string | null;
  title: string;
  location: string | null;
  experience: string | null;
  jd_text: string | null;
  url: string | null;
  apply_type: ApplyType;
  status: JobStatus;
  match_score: number | null;
  matching_skills: string[] | null;
  missing_skills: string[] | null;
  recommendation: string | null;
  posted_at: string | null;
  seen_at: string;
  created_at: string;
}

export interface Application {
  id: number;
  job_id: number;
  status: ApplicationStatus;
  apply_type: string | null;
  skip_reason: string | null;
  error: string | null;
  submitted_at: string | null;
  created_at: string;
}

export interface Approval {
  id: number;
  kind: 'apply' | 'message';
  ref_id: number;
  summary: string | null;
  payload: Record<string, unknown> | null;
  status: 'pending' | 'approved' | 'rejected' | 'executed' | 'failed';
  created_at: string;
  resolved_at: string | null;
}

/** Raw job scraped from a platform before persistence. */
export interface ScrapedJob {
  platform: Platform;
  externalJobId: string;
  companyName: string;
  title: string;
  location?: string;
  experience?: string;
  jdText?: string;
  url?: string;
  applyType?: ApplyType;
  postedAt?: string | null;
}
