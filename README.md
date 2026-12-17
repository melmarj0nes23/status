# BetterGov.ph Project Status Monitor

Automated availability and latency monitor for civic tech projects listed on [`about.bettergov.ph/projects/`](https://about.bettergov.ph/projects/).

Designed to run at **\$0/month** on Cloudflare Workers, Cron Triggers, D1, and Workers Static Assets, with a UI aligned to the **BETTERGOV.PH Design System (`design.md`)**.

---

## Free-Tier Architecture

- **Cron Schedule:** `*/15 * * * *` (96 runs/day — well under the 100,000 requests/day Free Tier cap).
- **Batching:** Checks up to **20 projects per cron run** (oldest checked first) so each invocation stays safely under Cloudflare's **50 subrequests/invocation** Free Tier limit.
- **Storage:** Cloudflare **D1** (SQLite) stores project status and 30-day check logs (automatically pruned).
- **Frontend:** React 19 + TypeScript + Tailwind CSS v4 + Vite, served via **Workers Static Assets**.

---

## Local Development (\$0)

1. Install dependencies:
   ```bash
   npm install
   ```
2. Apply the D1 schema locally:
   ```bash
   npm run db:migrate:local
   ```
3. Build the UI and start the local Worker + D1 dev server:
   ```bash
   npm run dev
   ```
4. Open the local URL printed by Wrangler and click **Check now** to run your first batch.

To run unit tests and typechecking:
```bash
npm test
npm run typecheck
```

---

## Deploy to Cloudflare (\$0/month)

1. Log in to Cloudflare via Wrangler:
   ```bash
   npx wrangler login
   ```
2. Create the remote D1 database:
   ```bash
   npx wrangler d1 create bettergov-status-db
   ```
   Copy the `database_id` from the command output into `wrangler.jsonc`.
3. Apply the D1 migration to production:
   ```bash
   npm run db:migrate:remote
   ```
4. Build and deploy:
   ```bash
   npm run deploy
   ```
