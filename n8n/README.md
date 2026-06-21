# n8n workflows

Import these into n8n (http://localhost:5678 → **Workflows → Import from File**):

- `naukri-discover.json` — every 30 min: `/discover/naukri` → `/qualify` → `/apply`
- `linkedin-discover.json` — every 30 min: `/discover/linkedin` → `/qualify` → `/apply`
- `daily-summary.json` — daily at 21:00: `/summary`

> Tip: stagger the two discover workflows (e.g. Naukri on the hour, LinkedIn at :15)
> so both browsers aren't scraping at the same moment. `/qualify` and `/apply` are
> platform-agnostic — they process whatever jobs are pending, so it's fine that both
> workflows call them.

They call the native host service at `http://host.docker.internal:4000`. If you run
the service on a different port, edit the HTTP Request node URLs.

After importing, open each workflow and toggle **Active** (top-right) to enable the schedule.

> Phase 2 will add `linkedin-discover`, `outreach`, and `followups` workflows hitting the
> matching endpoints (already stubbed in the service).
