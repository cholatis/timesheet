-- Per-person flag: an Admin who also fills a timesheet gets the daily reminder.
-- PM/SA/PG always get it (when notify_email is on); Admins only when this is on.
alter table public.profiles add column if not exists fills_timesheet boolean not null default false;
comment on column public.profiles.fills_timesheet is 'Admin who also fills a timesheet: included in the daily reminder (PM/SA/PG always are).';
