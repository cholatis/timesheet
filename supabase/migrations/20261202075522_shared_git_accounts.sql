-- Shared git accounts: one GitLab/GitHub account used by several people (e.g. a
-- team service account). Its push/merge events belong to nobody until one of
-- the linked people claims an event as theirs while filling the timesheet.
-- One claimer per event. No triggers (project rule): claim/unclaim are functions.

alter table public.git_identities
  add column shared boolean not null default false,
  alter column profile_id drop not null,
  add constraint git_identities_owner_check check (shared or profile_id is not null);

create table public.git_identity_members (
  identity_id uuid not null references public.git_identities (id) on delete cascade,
  profile_id  uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (identity_id, profile_id)
);
create index git_identity_members_profile_idx on public.git_identity_members (profile_id);

alter table public.git_identity_members enable row level security;
create policy git_identity_members_select on public.git_identity_members for select to authenticated
  using (profile_id = (select private.current_profile_id()) or (select private.is_admin()));
create policy git_identity_members_insert on public.git_identity_members for insert to authenticated
  with check ((select private.is_admin()));
create policy git_identity_members_delete on public.git_identity_members for delete to authenticated
  using ((select private.is_admin()));

-- People see the shared identities they belong to.
alter policy git_identities_select on public.git_identities
  using (
    profile_id = (select private.current_profile_id())
    or (select private.is_admin())
    or (shared and exists (
      select 1 from public.git_identity_members m
      where m.identity_id = git_identities.id and m.profile_id = (select private.current_profile_id())
    ))
  );

alter table public.git_events
  add column shared_identity_id uuid references public.git_identities (id) on delete set null,
  add column claimed_at timestamptz;
create index git_events_shared_date_idx on public.git_events (shared_identity_id, work_date)
  where shared_identity_id is not null;

-- Members of a shared account see its unclaimed events (to claim them).
alter policy git_events_select on public.git_events
  using (
    profile_id = (select private.current_profile_id())
    or (select private.is_admin())
    or private.is_pm_of(project_id)
    or (profile_id is null and shared_identity_id is not null and exists (
      select 1 from public.git_identity_members m
      where m.identity_id = git_events.shared_identity_id and m.profile_id = (select private.current_profile_id())
    ))
  );

-- Claim an unclaimed event of a shared account the caller belongs to.
create or replace function public.claim_git_event(p_event_id uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
  v_n  int;
begin
  if v_me is null then raise exception 'not signed in'; end if;
  update public.git_events e
     set profile_id = v_me, claimed_at = now()
   where e.id = p_event_id
     and e.profile_id is null
     and e.shared_identity_id is not null
     and exists (select 1 from public.git_identity_members m
                  where m.identity_id = e.shared_identity_id and m.profile_id = v_me);
  get diagnostics v_n = row_count;
  return v_n > 0;
end;
$$;

-- Give back an event the caller claimed (not events credited to them directly).
create or replace function public.unclaim_git_event(p_event_id uuid)
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_me uuid := private.current_profile_id();
  v_n  int;
begin
  if v_me is null then raise exception 'not signed in'; end if;
  update public.git_events e
     set profile_id = null, claimed_at = null
   where e.id = p_event_id and e.profile_id = v_me and e.claimed_at is not null;
  get diagnostics v_n = row_count;
  return v_n > 0;
end;
$$;

revoke execute on function public.claim_git_event(uuid) from public, anon;
revoke execute on function public.unclaim_git_event(uuid) from public, anon;
grant execute on function public.claim_git_event(uuid) to authenticated;
grant execute on function public.unclaim_git_event(uuid) to authenticated;
