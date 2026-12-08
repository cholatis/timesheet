-- Phase 3: commit ingestion.

-- Per-project override for the task-code pattern (null = app default).
alter table public.projects add column task_code_pattern text;

create table public.commits (
  id               uuid primary key default gen_random_uuid(),
  sha              text not null,
  project_repo_id  uuid not null references public.project_repos (id) on delete cascade,
  project_id       uuid not null references public.projects (id) on delete cascade,
  profile_id       uuid references public.profiles (id) on delete set null,
  author_email     text,
  author_name      text,
  author_username  text,
  committed_at     timestamptz not null,
  work_date        date generated always as (public.to_work_date(committed_at)) stored,
  branch           text,
  message          text not null default '',
  task_code        text,
  url              text,
  source           text not null default 'webhook' check (source in ('webhook','backfill')),
  created_at       timestamptz not null default now(),
  unique (project_repo_id, sha)
);
create index commits_profile_date_idx on public.commits (profile_id, work_date);
create index commits_project_date_idx on public.commits (project_id, work_date);
create index commits_unmapped_idx on public.commits (lower(author_email)) where profile_id is null;

-- Resolve author → profile (git_identities first, then company email).
create or replace function private.resolve_git_author(p_provider text, p_email text, p_username text)
returns uuid language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select gi.profile_id from public.git_identities gi
      where gi.provider = p_provider and p_email is not null and lower(gi.email) = lower(p_email) limit 1),
    (select gi.profile_id from public.git_identities gi
      where gi.provider = p_provider and p_username is not null and lower(gi.username) = lower(p_username) limit 1),
    (select p.id from public.profiles p where p_email is not null and lower(p.email) = lower(p_email) limit 1)
  )
$$;

create or replace function public.commits_before_insert()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_provider text;
begin
  select r.provider, r.project_id into v_provider, new.project_id
    from public.project_repos r where r.id = new.project_repo_id;
  if new.profile_id is null then
    new.profile_id := private.resolve_git_author(v_provider, new.author_email, new.author_username);
  end if;
  -- keep task_code only if the task exists in that project's plan
  if new.task_code is not null and not exists (
    select 1 from public.project_tasks t where t.project_id = new.project_id and t.task_code = new.task_code
  ) then
    new.task_code := null;
  end if;
  return new;
end $$;
create trigger commits_before_insert before insert on public.commits
  for each row execute function public.commits_before_insert();

-- Re-map: a new git identity (or a profile email) claims unowned commits.
create or replace function public.remap_commits_for_identity()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.commits c set profile_id = new.profile_id
    from public.project_repos r
   where c.project_repo_id = r.id and c.profile_id is null and r.provider = new.provider
     and ((new.email is not null and lower(c.author_email) = lower(new.email))
       or (new.username is not null and lower(c.author_username) = lower(new.username)));
  return new;
end $$;
create trigger git_identities_remap after insert or update on public.git_identities
  for each row execute function public.remap_commits_for_identity();

create or replace function public.remap_commits_for_profile()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  update public.commits set profile_id = new.id
   where profile_id is null and lower(author_email) = lower(new.email);
  return new;
end $$;
create trigger profiles_remap_commits after insert or update of email on public.profiles
  for each row execute function public.remap_commits_for_profile();

revoke execute on function public.commits_before_insert() from public, anon, authenticated;
revoke execute on function public.remap_commits_for_identity() from public, anon, authenticated;
revoke execute on function public.remap_commits_for_profile() from public, anon, authenticated;
revoke execute on function private.resolve_git_author(text, text, text) from public, anon, authenticated;

-- RLS: own commits, PM of project, admin. Writes only via service role (webhook).
alter table public.commits enable row level security;
create policy commits_select on public.commits for select to authenticated
  using (
    profile_id = (select private.current_profile_id())
    or (select private.is_admin())
    or private.is_pm_of(project_id)
  );
-- Admin can fix ownership/task of a commit manually.
create policy commits_admin_update on public.commits for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
