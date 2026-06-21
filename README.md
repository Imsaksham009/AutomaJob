# AI Job Search Agent

Automates the full job-search loop for **Saksham Gupta** — discover jobs, qualify them
with Gemini, apply (with optional human approval), find & message recruiters/employees,
follow up, and report everything to Discord. Optimizes for **interviews**, not raw
application count.

**Phase 1 (implemented):** full Naukri loop — discover → qualify → apply → track → Discord.
**Phase 2 (scaffolded):** LinkedIn Easy Apply, recruiter/employee outreach, follow-ups, admin dashboard.
**Phase 3 (room only):** Instahyre, Wellfound, company career pages.

## Architecture

```
Docker:  PostgreSQL  +  n8n (schedule / notify / approval triggers)
                              │ HTTP (host.docker.internal:4000)
                              ▼
Native (Mac):  Node + TypeScript service
               Fastify API → Pipelines → Playwright (headful, persistent session)
                                          Gemini AI layer
                                          Discord bot (notify + approval)
```

The service runs **natively** (not in Docker) so Playwright drives a real headful
Chrome on your own IP. Postgres + n8n run in Docker.

## Stack

- **Node 24 + TypeScript**, Fastify HTTP API
- **Playwright** (`launchPersistentContext`, real Chrome channel) + stealth
- **PostgreSQL 16** (Docker), plain-SQL repositories
- **Gemini** via `@google/genai` (model from `GEMINI_MODEL`)
- **n8n** (Docker) for scheduling / orchestration
- **Discord** (`discord.js`) for notifications + approval gates
- **pino** logging (stdout + `logs` table)

## Setup

1. **Install deps & browser**
   ```bash
   npm install
   npm run pw:install
   ```
2. **Start infra**
   ```bash
   docker compose up -d        # Postgres + n8n (n8n UI at http://localhost:5678)
   ```
3. **Configure**
   - Copy `.env.example` → `.env` and fill `GEMINI_API_KEY`, `DISCORD_BOT_TOKEN`,
     `DISCORD_CHANNEL_ID`. (`GEMINI_API_KEY` is already set.)
   - Edit `config/profile.json` — fill the `TODO` fields (current/expected CTC, notice period).
4. **Create schema**
   ```bash
   npm run db:migrate
   ```
5. **Seed your Naukri login once** (handles OTP/2FA manually; session persists)
   ```bash
   npm run login:naukri
   ```
6. **Run the service**
   ```bash
   npm run dev                 # http://localhost:4000  (GET /health)
   ```

## How it runs

`AUTO_APPLY` and `AUTO_MESSAGE` default to **false** → the agent generates the action,
stores it, and asks for approval via Discord buttons before executing.

### Endpoints (triggered by n8n or curl)

| Method | Path | What it does |
| ------ | ---- | ------------ |
| GET  | `/health` | liveness |
| POST | `/discover/naukri` | search Naukri, store new jobs (deduped) |
| POST | `/qualify` | Gemini-score `new` jobs; ≥ `MATCH_SCORE_THRESHOLD` → `qualified` |
| POST | `/apply` | apply to qualified Naukri easy/direct jobs (external → skip) |
| POST | `/actions/:id/approve` | execute a pending approval (Discord button callback) |
| POST | `/actions/:id/reject` | cancel a pending approval |
| POST | `/summary` | compute + send daily Discord summary |

Phase-2 endpoints (`/discover/linkedin`, `/outreach/*`, `/followups/run`) are stubbed.

### n8n workflows

Import the JSON in `n8n/workflows/` into n8n. They call the host service on a schedule
(`naukri-discover` every 30 min, `daily-summary` once/day).

## Verify end-to-end

```bash
docker compose up -d
npm run db:migrate
npm run dev &                            # service up
curl -XPOST localhost:4000/discover/naukri   # jobs land in DB + Discord ping
curl -XPOST localhost:4000/qualify           # scores populated, ≥75 → qualified
curl -XPOST localhost:4000/apply             # Discord approval cards (AUTO_APPLY=false)
curl -XPOST localhost:4000/summary           # daily summary to Discord
```

## Project layout

```
config/profile.json     your profile (single source of truth for Gemini)
db/schema.sql           full schema;  db/migrate.ts  applies it
src/config/             env + profile loaders (zod-validated)
src/db/                 pg client + repositories
src/ai/                 Gemini wrapper + scoreJob / answerQuestions / messages
src/browser/            persistent context, human delays, rate limiter
src/platforms/naukri/   login / search / apply / selectors
src/platforms/linkedin/ Phase-2 scaffolding
src/outreach/           Phase-2 recruiter / employee / follow-up
src/notify/             Discord bot + notifications
src/pipeline/           discover / qualify / apply orchestration
src/server.ts           Fastify API
scripts/login.ts        one-time interactive login seeder
n8n/workflows/          exported n8n workflow JSON
```

## Notes

- Selectors for Naukri/LinkedIn live in `selectors.ts` per platform — update there if a
  site changes its DOM.
- Sessions (login cookies) are stored under `.sessions/` and are git-ignored. Never commit them.
