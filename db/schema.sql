-- AI Job Search Agent — PostgreSQL schema
-- Idempotent: safe to run repeatedly (CREATE ... IF NOT EXISTS).

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ── companies ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS companies (
  id           SERIAL PRIMARY KEY,
  name         TEXT NOT NULL,
  domain       TEXT,
  linkedin_url TEXT,
  careers_url  TEXT,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (name)
);

-- ── jobs ──────────────────────────────────────────────────
-- status: new | qualified | skipped | applied | failed
-- apply_type: easy | direct | external | unknown
CREATE TABLE IF NOT EXISTS jobs (
  id              SERIAL PRIMARY KEY,
  platform        TEXT NOT NULL,                 -- naukri | linkedin
  external_job_id TEXT NOT NULL,
  company_id      INTEGER REFERENCES companies(id) ON DELETE SET NULL,
  company_name    TEXT,
  title           TEXT NOT NULL,
  location        TEXT,
  experience      TEXT,
  jd_text         TEXT,
  url             TEXT,
  apply_type      TEXT NOT NULL DEFAULT 'unknown',
  status          TEXT NOT NULL DEFAULT 'new',
  match_score     INTEGER,
  matching_skills JSONB,
  missing_skills  JSONB,
  recommendation  TEXT,
  posted_at       TIMESTAMPTZ,
  seen_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (platform, external_job_id)
);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
CREATE INDEX IF NOT EXISTS idx_jobs_platform ON jobs(platform);

-- ── applications ──────────────────────────────────────────
-- status: pending | needs_approval | submitted | skipped | failed
CREATE TABLE IF NOT EXISTS applications (
  id           SERIAL PRIMARY KEY,
  job_id       INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  status       TEXT NOT NULL DEFAULT 'pending',
  apply_type   TEXT,
  skip_reason  TEXT,
  error        TEXT,
  submitted_at TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (job_id)
);
CREATE INDEX IF NOT EXISTS idx_applications_status ON applications(status);

-- ── answers (every Gemini-generated application answer) ───
CREATE TABLE IF NOT EXISTS answers (
  id             SERIAL PRIMARY KEY,
  application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  question       TEXT NOT NULL,
  answer         TEXT NOT NULL,
  source         TEXT NOT NULL DEFAULT 'gemini',
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ── recruiters ────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS recruiters (
  id            SERIAL PRIMARY KEY,
  company_id    INTEGER REFERENCES companies(id) ON DELETE SET NULL,
  company_name  TEXT,
  name          TEXT NOT NULL,
  role          TEXT,
  linkedin_url  TEXT,
  source_job_id INTEGER REFERENCES jobs(id) ON DELETE SET NULL,
  status        TEXT NOT NULL DEFAULT 'discovered',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (linkedin_url)
);

-- ── employees (referral targets, max 5/company enforced in code) ──
CREATE TABLE IF NOT EXISTS employees (
  id            SERIAL PRIMARY KEY,
  company_id    INTEGER REFERENCES companies(id) ON DELETE SET NULL,
  company_name  TEXT,
  name          TEXT NOT NULL,
  role          TEXT,
  linkedin_url  TEXT,
  source_job_id INTEGER REFERENCES jobs(id) ON DELETE SET NULL,
  status        TEXT NOT NULL DEFAULT 'discovered',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (linkedin_url)
);

-- ── messages (recruiter / employee outreach) ──────────────
-- target_type: recruiter | employee
-- status: draft | needs_approval | sent | failed | skipped
CREATE TABLE IF NOT EXISTS messages (
  id           SERIAL PRIMARY KEY,
  target_type  TEXT NOT NULL,
  target_id    INTEGER NOT NULL,
  job_id       INTEGER REFERENCES jobs(id) ON DELETE SET NULL,
  channel      TEXT NOT NULL DEFAULT 'linkedin',
  body         TEXT NOT NULL,
  status       TEXT NOT NULL DEFAULT 'draft',
  generated_by TEXT NOT NULL DEFAULT 'gemini',
  sent_at      TIMESTAMPTZ,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_messages_status ON messages(status);

-- ── followups (max 2 per message) ─────────────────────────
CREATE TABLE IF NOT EXISTS followups (
  id            SERIAL PRIMARY KEY,
  message_id    INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  sequence_no   INTEGER NOT NULL,         -- 1 or 2
  body          TEXT,
  status        TEXT NOT NULL DEFAULT 'pending',  -- pending | sent | skipped
  scheduled_for TIMESTAMPTZ,
  sent_at       TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (message_id, sequence_no)
);

-- ── daily_counters (enforce outreach caps) ────────────────
CREATE TABLE IF NOT EXISTS daily_counters (
  id                  SERIAL PRIMARY KEY,
  day                 DATE NOT NULL,
  recruiter_msgs      INTEGER NOT NULL DEFAULT 0,
  employee_msgs       INTEGER NOT NULL DEFAULT 0,
  connection_requests INTEGER NOT NULL DEFAULT 0,
  applications_sent   INTEGER NOT NULL DEFAULT 0,
  UNIQUE (day)
);

-- ── approvals (pending human-approval actions) ────────────
-- kind: apply | message
-- status: pending | approved | rejected | executed | failed
CREATE TABLE IF NOT EXISTS approvals (
  id          SERIAL PRIMARY KEY,
  kind        TEXT NOT NULL,
  ref_id      INTEGER NOT NULL,          -- application_id or message_id
  summary     TEXT,
  payload     JSONB,
  status      TEXT NOT NULL DEFAULT 'pending',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_approvals_status ON approvals(status);

-- ── logs (full action trail) ──────────────────────────────
CREATE TABLE IF NOT EXISTS logs (
  id         SERIAL PRIMARY KEY,
  level      TEXT NOT NULL DEFAULT 'info',
  scope      TEXT,
  action     TEXT,
  ref_type   TEXT,
  ref_id     INTEGER,
  message    TEXT,
  meta       JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_logs_created ON logs(created_at);
