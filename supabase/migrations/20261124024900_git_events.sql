-- Work evidence = git push and merged MR/PR, attributed to the authenticated
-- GitLab/GitHub account (username / user id), not to the commit author email,
-- which anyone can set. Replaces public.commits as the source for drafts and
-- reports (commits is no longer written; drop it later).

-- Stable provider user id, learned from webhooks (usernames can be renamed).
alter table public.git_identities add column external_id text;
create unique index git_identities_provider_external_id_key
  on public.git_identities (provider, external_id) where external_id is not null;

create table public.git_events (
  id                  uuid primary key default gen_random_uuid(),
  kind                text not null check (kind in ('push', 'merge')),
  -- push: "push:<branch>:<head sha>", merge: "merge:<MR iid / PR number>"
  external_key        text not null,
  project_repo_id     uuid not null references public.project_repos (id) on delete cascade,
  project_id          uuid not null references public.projects (id) on delete cascade,
  -- push: who pushed; merge: who opened the MR/PR
  profile_id          uuid references public.profiles (id) on delete set null,
  actor_external_id   text,
  actor_username      text,
  actor_name          text,
  -- merge only: who pressed merge (informational)
  merged_by_username  text,
  occurred_at         timestamptz not null,
  work_date           date generated always as (public.to_work_date(occurred_at)) stored,
  branch              text,  -- push: pushed branch, merge: target branch
  source_branch       text,  -- merge only
  title               text not null default '',
  commit_count        integer not null default 0,
  task_codes          text[] not null default '{}',
  url                 text,
  source              text not null default 'webhook' check (source in ('webhook', 'backfill')),
  created_at          timestamptz not null default now(),
  unique (project_repo_id, external_key)
);
create index git_events_profile_date_idx on public.git_events (profile_id, work_date);
create index git_events_project_date_idx on public.git_events (project_id, work_date);
create index git_events_unmapped_idx on public.git_events (lower(actor_username)) where profile_id is null;

-- RLS: own events, PM of the project, admin. Inserts only via service role (webhook).
alter table public.git_events enable row level security;
create policy git_events_select on public.git_events for select to authenticated
  using (
    profile_id = (select private.current_profile_id())
    or (select private.is_admin())
    or private.is_pm_of(project_id)
  );
create policy git_events_admin_update on public.git_events for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- Only admins may link a git account to a person (otherwise anyone could claim
-- a teammate's pushes). People still see their own identities.
alter policy git_identities_insert on public.git_identities
  with check ((select private.is_admin()));
alter policy git_identities_update on public.git_identities
  using ((select private.is_admin())) with check ((select private.is_admin()));
alter policy git_identities_delete on public.git_identities
  using ((select private.is_admin()));
