-- Phase 6: morning reminder log (written by the server with the service role).
create table public.email_log (
  id            bigint generated always as identity primary key,
  profile_id    uuid references public.profiles (id) on delete set null,
  to_email      text not null,
  type          text not null check (type in ('daily_reminder','test')),
  run_date      date not null,
  pending_days  int not null default 0,
  status        text not null check (status in ('sent','failed')),
  attempts      int not null default 1,
  error         text,
  sent_at       timestamptz not null default now()
);
create index email_log_run_idx on public.email_log (run_date, profile_id);
create index email_log_sent_at_idx on public.email_log (sent_at desc);

alter table public.email_log enable row level security;
create policy email_log_admin_select on public.email_log for select to authenticated
  using ((select private.is_admin()));
