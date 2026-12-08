# Timesheet — operations

## Components

| Part | Where | Notes |
|---|---|---|
| Web app (Next.js 16) | Vercel *(to deploy)* | env vars: see `.env.example` |
| Database / Auth | Supabase project `uoqkghibjmcpwvbcsewx` ("MyTimeSheet", region ap-southeast-2) | **No DB triggers** (project rule) |
| Commit webhooks | Supabase Edge Function `git-webhook` | secrets: `GITLAB_WEBHOOK_SECRET`, `GITHUB_WEBHOOK_SECRET`, optional `GITLAB_API_TOKEN`, `GITHUB_API_TOKEN` |
| Morning reminder | Supabase `pg_cron` → `POST {APP_BASE_URL}/api/cron/daily-reminder` | `supabase/manual/schedule_daily_reminder.sql` |
| Email (app) | Microsoft Graph `sendMail` as `pms@gec.co.th`, display name "timesheet mgr" (Entra app `PMS-Mail-Sender`, application permission `Mail.Send`) | reminders, test mail |
| Email (Supabase Auth) | Gmail SMTP (`gecdotnet2016@gmail.com`, App Password) set in Supabase Dashboard | password codes only |

## Error monitoring

- Server errors are written as one JSON line per error by `instrumentation.ts`
  (`"source":"next"`) → **Vercel → Project → Logs**, filter `level:error`.
- Users see a friendly page with an error code (`digest`) — search the logs for it.
- Edge Function: Supabase Dashboard → Edge Functions → `git-webhook` → Logs.
- Reminder runs: Admin → Email reminders (log of every mail) and
  `select * from cron.job_run_details order by start_time desc limit 20;`
- Optional: add Sentry (`@sentry/nextjs`) and call it from `onRequestError`.

## Backups

Current state (checked 2026-11-20): `pitr_enabled = false`, no scheduled backups
listed — the project is on the **Free** plan, which has **no downloadable backups**.

Recommended (pick one before go-live):
1. **Supabase Pro** — daily backups kept 7 days; add PITR if needed.
2. **Nightly dump** (works on Free): run from any always-on machine or CI
   ```bash
   # DB connection string: Dashboard → Project Settings → Database → Connection string (session pooler)
   npx supabase db dump --db-url "$SUPABASE_DB_URL" -f "backup-$(date +%F)-schema.sql"
   npx supabase db dump --db-url "$SUPABASE_DB_URL" --data-only -f "backup-$(date +%F)-data.sql"
   ```
   Keep 30 days, store outside Supabase (company drive / S3). Test a restore once.

## Secrets & renewal calendar

| Secret | Where stored | Expires | Action |
|---|---|---|---|
| `GRAPH_CLIENT_SECRET` | app env (server only) | as set in Entra (usually 6–24 months) | ask IT for the expiry date; calendar reminder 1 month before; new secret → update env and redeploy |
| Gmail App Password | Supabase Auth SMTP only | No expiry; **revoked if the Google password changes or 2-Step is turned off** | after any Google account change: create a new App Password, update Supabase Auth SMTP |
| `CRON_SECRET` | app env + Supabase Vault `cron_secret` | none | rotate yearly (update both) |
| Webhook secrets | Supabase Edge Function secrets + GitHub/GitLab webhook settings | none | rotate yearly |
| `GITHUB_API_TOKEN` / `GITLAB_API_TOKEN` | Supabase Edge Function secrets | as set when created (≤ 1 year) | calendar reminder 2 weeks before |
| Supabase personal access token (dev tooling) | developer machine only | as set | revoke tokens shown in chat logs |
| `SUPABASE_SECRET_KEY` | app env (server only) | none | rotate if leaked: Dashboard → API keys |

> Remove plaintext passwords from `README.md` in the planning folder.

## Checks

```bash
pnpm typecheck && pnpm lint      # static
pnpm test                         # unit (draft engine, Excel parser, task-code regex, report maths, email)
pnpm test:rls                     # RLS / permission suites against Supabase (needs SUPABASE_ACCESS_TOKEN)
pnpm e2e                          # Playwright on port 3100 (reuses `pnpm dev`): email link → login → save → next card (desktop, Android, iPhone)
```

## Go-live checklist

- [ ] Deploy to Vercel (production + preview), set env vars, `APP_BASE_URL` = production URL
- [ ] Supabase Auth → URL Configuration: Site URL = production URL
- [ ] Run `supabase/manual/schedule_daily_reminder.sql` with the production URL
- [ ] Seed users (Admin → Users → เพิ่มผู้ใช้ → ส่งรหัสตั้งรหัสผ่าน), holidays (Admin → Holidays → Import CSV)
- [ ] Register repos + webhooks (`docs/git-setup.md`)
- [ ] Backup plan in place (above)
