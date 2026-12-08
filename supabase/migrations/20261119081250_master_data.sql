-- Phase 2: master data — git identities, projects, members, repos, tasks, holidays.

create table public.git_identities (
  id          uuid primary key default gen_random_uuid(),
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  provider    text not null check (provider in ('gitlab','github')),
  email       text,
  username    text,
  created_at  timestamptz not null default now(),
  check (email is not null or username is not null)
);
create unique index git_identities_provider_email_key on public.git_identities (provider, lower(email)) where email is not null;
create unique index git_identities_provider_username_key on public.git_identities (provider, lower(username)) where username is not null;
create index git_identities_profile_idx on public.git_identities (profile_id);

create table public.projects (
  id           uuid primary key default gen_random_uuid(),
  code         text not null unique,
  name         text not null,
  customer     text,
  type         text not null default 'Project' check (type in ('Project','MA','CR','Internal')),
  status       text not null default 'active' check (status in ('active','closed')),
  color        text not null default '#6366f1' check (color ~ '^#[0-9a-fA-F]{6}$'),
  start_date   date,
  end_date     date,
  -- Excel plan column mapping (see lib/excel-plan); null = default OR Space layout
  plan_mapping jsonb,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);
create trigger projects_set_updated_at before update on public.projects
  for each row execute function public.set_updated_at();

create table public.project_members (
  id              uuid primary key default gen_random_uuid(),
  project_id      uuid not null references public.projects (id) on delete cascade,
  profile_id      uuid not null references public.profiles (id) on delete cascade,
  is_pm           boolean not null default false,
  allocation_pct  numeric(5,2) not null default 100 check (allocation_pct between 0 and 100),
  start_date      date,
  end_date        date,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (project_id, profile_id),
  check (end_date is null or start_date is null or end_date >= start_date)
);
create index project_members_profile_idx on public.project_members (profile_id, project_id);
create index project_members_pm_idx on public.project_members (profile_id) where is_pm;
create trigger project_members_set_updated_at before update on public.project_members
  for each row execute function public.set_updated_at();

create table public.project_repos (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references public.projects (id) on delete cascade,
  provider     text not null check (provider in ('gitlab','github')),
  base_url     text not null,
  repo_path    text not null,
  external_id  text,
  created_at   timestamptz not null default now(),
  unique (provider, base_url, repo_path)
);
create index project_repos_project_idx on public.project_repos (project_id);

create table public.project_tasks (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references public.projects (id) on delete cascade,
  task_code     text not null,
  title         text not null,
  group_code    text,
  group_name    text,
  team          text,
  start_date    date,
  end_date      date,
  status        text,
  pct_complete  numeric(5,2),
  remark        text,
  sort_order    int not null default 0,
  archived      boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (project_id, task_code)
);
create index project_tasks_active_range_idx on public.project_tasks (project_id, start_date, end_date) where not archived;
create trigger project_tasks_set_updated_at before update on public.project_tasks
  for each row execute function public.set_updated_at();

create table public.holidays (
  date  date primary key,
  name  text not null
);

-- ---------------------------------------------------------------------------
-- Helper: PM of a project
-- ---------------------------------------------------------------------------
create or replace function private.is_pm_of(p_project_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.project_members m
    where m.project_id = p_project_id and m.is_pm
      and m.profile_id = (select private.current_profile_id())
  )
$$;
revoke execute on function private.is_pm_of(uuid) from public, anon;
grant execute on function private.is_pm_of(uuid) to authenticated, service_role;

-- PMs (non-admin) may manage members but not grant/revoke PM.
create or replace function public.project_members_guard()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if (select auth.uid()) is null or private.is_admin() then
    return coalesce(new, old);
  end if;
  if tg_op = 'INSERT' and new.is_pm then
    raise exception 'only admin can assign PM' using errcode = '42501';
  elsif tg_op = 'UPDATE' and new.is_pm is distinct from old.is_pm then
    raise exception 'only admin can assign PM' using errcode = '42501';
  elsif tg_op = 'DELETE' and old.is_pm then
    raise exception 'only admin can remove a PM' using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;
create trigger project_members_guard before insert or update or delete on public.project_members
  for each row execute function public.project_members_guard();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.git_identities  enable row level security;
alter table public.projects        enable row level security;
alter table public.project_members enable row level security;
alter table public.project_repos   enable row level security;
alter table public.project_tasks   enable row level security;
alter table public.holidays        enable row level security;

-- git identities: own + admin
create policy git_identities_select on public.git_identities for select to authenticated
  using (profile_id = (select private.current_profile_id()) or (select private.is_admin()));
create policy git_identities_insert on public.git_identities for insert to authenticated
  with check (profile_id = (select private.current_profile_id()) or (select private.is_admin()));
create policy git_identities_update on public.git_identities for update to authenticated
  using (profile_id = (select private.current_profile_id()) or (select private.is_admin()))
  with check (profile_id = (select private.current_profile_id()) or (select private.is_admin()));
create policy git_identities_delete on public.git_identities for delete to authenticated
  using (profile_id = (select private.current_profile_id()) or (select private.is_admin()));

-- projects: read all signed-in; write admin
create policy projects_select on public.projects for select to authenticated using (true);
create policy projects_insert on public.projects for insert to authenticated with check ((select private.is_admin()));
create policy projects_update on public.projects for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy projects_delete on public.projects for delete to authenticated using ((select private.is_admin()));

-- members: read all signed-in (pickers/allocation); write admin or PM of project
create policy project_members_select on public.project_members for select to authenticated using (true);
create policy project_members_insert on public.project_members for insert to authenticated
  with check ((select private.is_admin()) or private.is_pm_of(project_id));
create policy project_members_update on public.project_members for update to authenticated
  using ((select private.is_admin()) or private.is_pm_of(project_id))
  with check ((select private.is_admin()) or private.is_pm_of(project_id));
create policy project_members_delete on public.project_members for delete to authenticated
  using ((select private.is_admin()) or private.is_pm_of(project_id));

-- repos: read all signed-in; write admin
create policy project_repos_select on public.project_repos for select to authenticated using (true);
create policy project_repos_insert on public.project_repos for insert to authenticated with check ((select private.is_admin()));
create policy project_repos_update on public.project_repos for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy project_repos_delete on public.project_repos for delete to authenticated using ((select private.is_admin()));

-- tasks: read all signed-in; write admin or PM of project
create policy project_tasks_select on public.project_tasks for select to authenticated using (true);
create policy project_tasks_insert on public.project_tasks for insert to authenticated
  with check ((select private.is_admin()) or private.is_pm_of(project_id));
create policy project_tasks_update on public.project_tasks for update to authenticated
  using ((select private.is_admin()) or private.is_pm_of(project_id))
  with check ((select private.is_admin()) or private.is_pm_of(project_id));
create policy project_tasks_delete on public.project_tasks for delete to authenticated
  using ((select private.is_admin()) or private.is_pm_of(project_id));

-- holidays: read all signed-in; write admin
create policy holidays_select on public.holidays for select to authenticated using (true);
create policy holidays_insert on public.holidays for insert to authenticated with check ((select private.is_admin()));
create policy holidays_update on public.holidays for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy holidays_delete on public.holidays for delete to authenticated using ((select private.is_admin()));
