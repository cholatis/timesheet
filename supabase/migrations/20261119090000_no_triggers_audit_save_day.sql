-- Rule: no triggers in the database (2026-11-19).
-- Moves every trigger's job into RLS/grants, explicit functions, or app code,
-- and adds the Phase 5 audit log + save_timesheet_day() without triggers.
-- Run once in Supabase Dashboard → SQL Editor (project uoqkghibjmcpwvbcsewx).

-- 1. Drop all triggers and their trigger functions ----------------------------
drop trigger if exists on_auth_user_created on auth.users;
drop trigger if exists profiles_set_updated_at on public.profiles;
drop trigger if exists profiles_guard_columns on public.profiles;
drop trigger if exists profiles_remap_commits on public.profiles;
drop trigger if exists projects_set_updated_at on public.projects;
drop trigger if exists project_members_set_updated_at on public.project_members;
drop trigger if exists project_members_guard on public.project_members;
drop trigger if exists project_tasks_set_updated_at on public.project_tasks;
drop trigger if exists commits_before_insert on public.commits;
drop trigger if exists git_identities_remap on public.git_identities;
drop trigger if exists timesheet_entries_set_updated_at on public.timesheet_entries;
drop trigger if exists timesheet_entries_check_task on public.timesheet_entries;
drop trigger if exists timesheet_entries_day_total on public.timesheet_entries;

drop function if exists public.handle_new_user();
drop function if exists public.profiles_guard_columns();
drop function if exists public.remap_commits_for_profile();
drop function if exists public.remap_commits_for_identity();
drop function if exists public.project_members_guard();
drop function if exists public.commits_before_insert();
drop function if exists public.timesheet_entries_check_task();
drop function if exists public.timesheet_entries_check_day_total();
drop function if exists public.set_updated_at();
drop function if exists private.resolve_git_author(text, text, text);

-- 2. Profiles ------------------------------------------------------------------
-- Users may change only nickname / notify_email (column privilege, not a trigger).
-- Admin edits go through the server with the service role after a role check.
revoke update on public.profiles from authenticated;
grant update (nickname, notify_email, updated_at) on public.profiles to authenticated;

-- First login: link a pre-created profile by email, or create a PG profile.
-- Called explicitly by the app (/auth/callback) — replaces the auth.users trigger.
create or replace function public.ensure_my_profile()
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_email text := lower(nullif(auth.jwt() ->> 'email', ''));
  v_meta  jsonb := coalesce(auth.jwt() -> 'user_metadata', '{}'::jsonb);
  v_name  text;
  v_id    uuid;
begin
  if v_uid is null or v_email is null then
    return null;
  end if;
  select id into v_id from public.profiles where auth_user_id = v_uid;
  if v_id is not null then
    return v_id;
  end if;

  update public.profiles set auth_user_id = v_uid, updated_at = now()
   where lower(email) = v_email and auth_user_id is null
  returning id into v_id;

  if v_id is null then
    v_name := coalesce(nullif(v_meta ->> 'full_name', ''), nullif(v_meta ->> 'name', ''), v_email);
    insert into public.profiles (auth_user_id, email, full_name, role, active)
    values (v_uid, v_email, v_name, 'pg', true)
    on conflict do nothing
    returning id into v_id;
  end if;
  return v_id;
end $$;
revoke execute on function public.ensure_my_profile() from public, anon;
grant execute on function public.ensure_my_profile() to authenticated;

-- 3. Project members: PMs manage non-PM members only (RLS replaces the guard).
drop policy if exists project_members_insert on public.project_members;
drop policy if exists project_members_update on public.project_members;
drop policy if exists project_members_delete on public.project_members;
create policy project_members_insert on public.project_members for insert to authenticated
  with check ((select private.is_admin()) or (private.is_pm_of(project_id) and not is_pm));
create policy project_members_update on public.project_members for update to authenticated
  using ((select private.is_admin()) or (private.is_pm_of(project_id) and not is_pm))
  with check ((select private.is_admin()) or (private.is_pm_of(project_id) and not is_pm));
create policy project_members_delete on public.project_members for delete to authenticated
  using ((select private.is_admin()) or (private.is_pm_of(project_id) and not is_pm));

-- 4. Audit log (written explicitly by save_timesheet_day and by the server) ----
create table if not exists public.audit_log (
  id          bigint generated always as identity primary key,
  table_name  text not null,
  record_id   text not null,
  action      text not null check (action in ('insert','update','delete')),
  old_value   jsonb,
  new_value   jsonb,
  changed_by  uuid references public.profiles (id) on delete set null,
  changed_at  timestamptz not null default now()
);
create index if not exists audit_log_record_idx on public.audit_log (table_name, record_id);
create index if not exists audit_log_changed_at_idx on public.audit_log (changed_at desc);
create index if not exists audit_log_changed_by_idx on public.audit_log (changed_by, changed_at desc);
create index if not exists audit_log_ts_owner_day_idx on public.audit_log
  ((coalesce(new_value, old_value) ->> 'profile_id'), (coalesce(new_value, old_value) ->> 'work_date'))
  where table_name = 'timesheet_entries';

alter table public.audit_log enable row level security;
drop policy if exists audit_log_admin_select on public.audit_log;
create policy audit_log_admin_select on public.audit_log for select to authenticated
  using ((select private.is_admin()));
revoke insert, update, delete on public.audit_log from anon, authenticated;

-- 5. Timesheet entries: writes only through save_timesheet_day() -------------
drop policy if exists timesheet_entries_insert on public.timesheet_entries;
drop policy if exists timesheet_entries_update on public.timesheet_entries;
drop policy if exists timesheet_entries_delete on public.timesheet_entries;
revoke insert, update, delete on public.timesheet_entries from anon, authenticated;

-- p_entries: [{id?, entry_type, project_id?, task_id?, leave_type?, hours, note?, source?}]
-- Rows with an id are updated, rows without are inserted, the caller's other
-- rows for that day are removed. Validates everything the old triggers did and
-- writes one audit row per real change. Only ever touches the caller's rows.
create or replace function public.save_timesheet_day(p_work_date date, p_entries jsonb)
returns setof public.timesheet_entries
language plpgsql security definer set search_path = ''
as $$
declare
  v_me    uuid := private.current_profile_id();
  v_keep  uuid[];
  v_total numeric;
  v_old   public.timesheet_entries;
  v_new   public.timesheet_entries;
  e       jsonb;
begin
  if v_me is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if jsonb_typeof(p_entries) <> 'array' then
    raise exception 'entries must be an array' using errcode = '22023';
  end if;

  select coalesce(sum((x ->> 'hours')::numeric), 0) into v_total from jsonb_array_elements(p_entries) x;
  if v_total > 24 then
    raise exception 'total hours for % exceed 24 (%)', p_work_date, v_total using errcode = '23514';
  end if;

  -- every task must belong to its row's project
  if exists (
    select 1 from jsonb_array_elements(p_entries) x
    where nullif(x ->> 'task_id', '') is not null
      and not exists (
        select 1 from public.project_tasks t
        where t.id = (x ->> 'task_id')::uuid and t.project_id = nullif(x ->> 'project_id', '')::uuid)
  ) then
    raise exception 'task does not belong to project' using errcode = '23514';
  end if;

  select coalesce(array_agg((x ->> 'id')::uuid), '{}') into v_keep
    from jsonb_array_elements(p_entries) x where nullif(x ->> 'id', '') is not null;

  -- removed rows
  for v_old in
    delete from public.timesheet_entries
     where profile_id = v_me and work_date = p_work_date and not (id = any (v_keep))
    returning *
  loop
    insert into public.audit_log (table_name, record_id, action, old_value, changed_by)
    values ('timesheet_entries', v_old.id::text, 'delete', to_jsonb(v_old), v_me);
  end loop;

  for e in select * from jsonb_array_elements(p_entries) loop
    if nullif(e ->> 'id', '') is not null then
      select * into v_old from public.timesheet_entries
       where id = (e ->> 'id')::uuid and profile_id = v_me and work_date = p_work_date;
      if not found then
        raise exception 'entry % not found', e ->> 'id' using errcode = '42501';
      end if;
      update public.timesheet_entries set
        entry_type = e ->> 'entry_type',
        project_id = nullif(e ->> 'project_id', '')::uuid,
        task_id    = nullif(e ->> 'task_id', '')::uuid,
        leave_type = nullif(e ->> 'leave_type', ''),
        hours      = (e ->> 'hours')::numeric,
        note       = nullif(e ->> 'note', ''),
        source     = coalesce(nullif(e ->> 'source', ''), v_old.source),
        updated_at = now()
      where id = v_old.id
      returning * into v_new;
      if (to_jsonb(v_old) - 'updated_at') <> (to_jsonb(v_new) - 'updated_at') then
        insert into public.audit_log (table_name, record_id, action, old_value, new_value, changed_by)
        values ('timesheet_entries', v_new.id::text, 'update', to_jsonb(v_old), to_jsonb(v_new), v_me);
      end if;
    else
      insert into public.timesheet_entries
        (profile_id, work_date, entry_type, project_id, task_id, leave_type, hours, note, source)
      values (v_me, p_work_date, e ->> 'entry_type',
        nullif(e ->> 'project_id', '')::uuid, nullif(e ->> 'task_id', '')::uuid,
        nullif(e ->> 'leave_type', ''), (e ->> 'hours')::numeric,
        nullif(e ->> 'note', ''), coalesce(nullif(e ->> 'source', ''), 'manual'))
      returning * into v_new;
      insert into public.audit_log (table_name, record_id, action, new_value, changed_by)
      values ('timesheet_entries', v_new.id::text, 'insert', to_jsonb(v_new), v_me);
    end if;
  end loop;

  return query select * from public.timesheet_entries
    where profile_id = v_me and work_date = p_work_date order by created_at;
end $$;
revoke execute on function public.save_timesheet_day(date, jsonb) from public, anon;
grant execute on function public.save_timesheet_day(date, jsonb) to authenticated;

-- 6. Sanity check: no triggers left in our schemas ----------------------------
do $$
declare n int;
begin
  select count(*) into n from information_schema.triggers
   where trigger_schema in ('public', 'private')
      or (event_object_schema = 'auth' and trigger_name = 'on_auth_user_created');
  if n > 0 then
    raise exception 'triggers still present: %', n;
  end if;
end $$;
