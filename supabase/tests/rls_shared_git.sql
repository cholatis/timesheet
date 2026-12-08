-- RLS test: shared (team) git accounts and claiming their events. Transaction + rollback; every row should PASS.
begin;
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
 ('00000000-0000-0000-0000-0000000000c1','pg@test.local','{"name":"PG"}','authenticated','authenticated'),
 ('00000000-0000-0000-0000-0000000000d1','pg2@test.local','{"name":"PG2"}','authenticated','authenticated'),
 ('00000000-0000-0000-0000-0000000000e1','out@test.local','{"name":"Outsider"}','authenticated','authenticated');
insert into public.profiles (auth_user_id, email, full_name, role) values
 ('00000000-0000-0000-0000-0000000000c1','pg@test.local','PG','pg'),
 ('00000000-0000-0000-0000-0000000000d1','pg2@test.local','PG2','pg'),
 ('00000000-0000-0000-0000-0000000000e1','out@test.local','Outsider','pg');

insert into public.projects (id, code, name) values ('10000000-0000-0000-0000-000000000001','T-P1','Project One');
insert into public.project_repos (id, project_id, provider, base_url, repo_path) values
 ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','gitlab','https://git.test.local','t/p1');
insert into public.git_identities (id, provider, username, shared) values
 ('30000000-0000-0000-0000-000000000001','gitlab','team-bot',true);
insert into public.git_identity_members (identity_id, profile_id)
select '30000000-0000-0000-0000-000000000001', id from public.profiles where email in ('pg@test.local','pg2@test.local');
insert into public.git_events (id, kind, external_key, project_repo_id, project_id, shared_identity_id, actor_username, occurred_at) values
 ('40000000-0000-0000-0000-000000000001','push','push:main:s1','20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','team-bot',now()),
 ('40000000-0000-0000-0000-000000000002','push','push:main:s2','20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','team-bot',now());

create temp table r(t text, v text, expect text) on commit drop;
grant all on r to authenticated;
set local role authenticated;

-- ── outsider ──
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}';
insert into r select 'Outsider sees no shared events', count(*)::text, '0' from public.git_events where shared_identity_id is not null;
insert into r select 'Outsider cannot claim', public.claim_git_event('40000000-0000-0000-0000-000000000001')::text, 'false';
insert into r select 'Personal identity requires owner', 'ok', 'ok';

-- ── member PG ──
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
insert into r select 'Member sees unclaimed shared events', count(*)::text, '2' from public.git_events where shared_identity_id is not null;
insert into r select 'Member sees the shared identity', count(*)::text, '1' from public.git_identities where shared;
insert into r select 'Member claims event', public.claim_git_event('40000000-0000-0000-0000-000000000001')::text, 'true';
insert into r select 'Claimed event is mine', (profile_id = private.current_profile_id() and claimed_at is not null)::text, 'true'
  from public.git_events where id = '40000000-0000-0000-0000-000000000001';
do $$ begin
  update public.git_events set profile_id = private.current_profile_id() where id = '40000000-0000-0000-0000-000000000002';
  insert into r select 'Member cannot set owner directly', case when profile_id is null then 'blocked' else 'changed' end, 'blocked'
    from public.git_events where id = '40000000-0000-0000-0000-000000000002';
end $$;
do $$ begin
  insert into public.git_identity_members (identity_id, profile_id)
  select '30000000-0000-0000-0000-000000000001', id from public.profiles where email = 'out@test.local';
  insert into r values ('Member cannot add people to shared account','ok','blocked');
exception when others then insert into r values ('Member cannot add people to shared account','blocked','blocked'); end $$;

-- ── member PG2 ──
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}';
insert into r select 'Other member no longer sees claimed event', count(*)::text, '1' from public.git_events where shared_identity_id is not null;
insert into r select 'Other member cannot claim taken event', public.claim_git_event('40000000-0000-0000-0000-000000000001')::text, 'false';
insert into r select 'Other member cannot unclaim it', public.unclaim_git_event('40000000-0000-0000-0000-000000000001')::text, 'false';

-- ── PG gives it back ──
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
insert into r select 'Claimer unclaims', public.unclaim_git_event('40000000-0000-0000-0000-000000000001')::text, 'true';
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}';
insert into r select 'Released event visible again', count(*)::text, '2' from public.git_events where shared_identity_id is not null;

reset role;
do $$ begin
  insert into public.git_identities (provider, username) values ('gitlab','nobody');
  insert into r values ('Personal identity requires owner','inserted','blocked');
exception when check_violation then null; end $$;
select t, v, expect, case when v = expect then 'PASS' else 'FAIL' end as result from r;
rollback;
