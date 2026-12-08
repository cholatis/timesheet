-- Timesheet entries (schema from Phase 5; needed by the draft engine in Phase 4).
create table public.timesheet_entries (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  work_date   date not null,
  entry_type  text not null check (entry_type in ('work','leave')),
  project_id  uuid references public.projects (id) on delete restrict,
  task_id     uuid references public.project_tasks (id) on delete set null,
  leave_type  text check (leave_type in ('vacation','sick','personal','other')),
  hours       numeric(4,1) not null check (hours > 0 and hours <= 24 and hours * 2 = trunc(hours * 2)),
  note        text,
  source      text not null default 'manual' check (source in ('manual','accepted_draft')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (
    (entry_type = 'work'  and project_id is not null and leave_type is null)
 or (entry_type = 'leave' and leave_type is not null and project_id is null and task_id is null)
  )
);
create index timesheet_entries_profile_date_idx on public.timesheet_entries (profile_id, work_date);
create index timesheet_entries_project_date_idx on public.timesheet_entries (project_id, work_date) where project_id is not null;
create index timesheet_entries_task_idx on public.timesheet_entries (task_id) where task_id is not null;
create trigger timesheet_entries_set_updated_at before update on public.timesheet_entries
  for each row execute function public.set_updated_at();

-- task must belong to the entry's project
create or replace function public.timesheet_entries_check_task()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.task_id is not null and not exists (
    select 1 from public.project_tasks t where t.id = new.task_id and t.project_id = new.project_id
  ) then
    raise exception 'task does not belong to project' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger timesheet_entries_check_task before insert or update on public.timesheet_entries
  for each row execute function public.timesheet_entries_check_task();

-- daily total ≤ 24h, checked at commit so a day can be replaced in one transaction
create or replace function public.timesheet_entries_check_day_total()
returns trigger language plpgsql set search_path = ''
as $$
declare v_total numeric;
begin
  select coalesce(sum(hours), 0) into v_total from public.timesheet_entries
   where profile_id = new.profile_id and work_date = new.work_date;
  if v_total > 24 then
    raise exception 'total hours for % exceed 24 (%)', new.work_date, v_total using errcode = '23514';
  end if;
  return null;
end $$;
create constraint trigger timesheet_entries_day_total
  after insert or update on public.timesheet_entries
  deferrable initially deferred
  for each row execute function public.timesheet_entries_check_day_total();

revoke execute on function public.timesheet_entries_check_task() from public, anon, authenticated;
revoke execute on function public.timesheet_entries_check_day_total() from public, anon, authenticated;

alter table public.timesheet_entries enable row level security;
create policy timesheet_entries_select on public.timesheet_entries for select to authenticated
  using (
    profile_id = (select private.current_profile_id())
    or (select private.is_admin())
    or (project_id is not null and private.is_pm_of(project_id))
  );
create policy timesheet_entries_insert on public.timesheet_entries for insert to authenticated
  with check (profile_id = (select private.current_profile_id()));
create policy timesheet_entries_update on public.timesheet_entries for update to authenticated
  using (profile_id = (select private.current_profile_id()))
  with check (profile_id = (select private.current_profile_id()));
create policy timesheet_entries_delete on public.timesheet_entries for delete to authenticated
  using (profile_id = (select private.current_profile_id()));
