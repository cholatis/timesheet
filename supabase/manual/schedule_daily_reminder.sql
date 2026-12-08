-- Schedule the 08:00 (Asia/Bangkok) weekday reminder with pg_cron + pg_net.
-- Run in Supabase Dashboard → SQL Editor AFTER the app is deployed (Vercel),
-- replacing the two placeholders. pg_cron on Supabase runs in UTC:
-- 08:00 ICT = 01:00 UTC → '0 1 * * 1-5'.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Secrets live in Supabase Vault, not in the job text.
select vault.create_secret('https://<your-app>.vercel.app', 'app_base_url', 'Timesheet app base URL');
select vault.create_secret('<CRON_SECRET from the app env>', 'cron_secret', 'Bearer secret for /api/cron/*');

select cron.schedule(
  'timesheet-daily-reminder',
  '0 1 * * 1-5',
  $job$
  select net.http_post(
    url     := (select decrypted_secret from vault.decrypted_secrets where name = 'app_base_url')
               || '/api/cron/daily-reminder',
    headers := jsonb_build_object(
                 'Content-Type', 'application/json',
                 'Authorization', 'Bearer ' ||
                   (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret')),
    body    := '{}'::jsonb,
    timeout_milliseconds := 300000
  );
  $job$
);

-- Check:   select * from cron.job;
-- History: select * from cron.job_run_details order by start_time desc limit 10;
-- Result:  select * from net._http_response order by created desc limit 5;
-- Undo:    select cron.unschedule('timesheet-daily-reminder');
