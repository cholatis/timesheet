-- RLS test for Phase 2 master data (no-trigger version). Transaction + rollback; every row should PASS.
begin;
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
 ('00000000-0000-0000-0000-0000000000a1','adm@test.local','{"name":"Admin"}','authenticated','authenticated'),
 ('00000000-0000-0000-0000-0000000000b1','pm@test.local','{"name":"PM"}','authenticated','authenticated'),
 ('00000000-0000-0000-0000-0000000000c1','pg@test.local','{"name":"PG"}','authenticated','authenticated'),
 ('00000000-0000-0000-0000-0000000000d1','pg2@test.local','{"name":"PG2"}','authenticated','authenticated');
-- no triggers: create the profiles explicitly
insert into public.profiles (auth_user_id, email, full_name, role) values
 ('00000000-0000-0000-0000-0000000000a1','adm@test.local','Admin','admin'),
 ('00000000-0000-0000-0000-0000000000b1','pm@test.local','PM','pm'),
 ('00000000-0000-0000-0000-0000000000c1','pg@test.local','PG','pg'),
 ('00000000-0000-0000-0000-0000000000d1','pg2@test.local','PG2','pg');

insert into public.projects (id, code, name) values
 ('10000000-0000-0000-0000-000000000001','T-P1','Project One'),
 ('10000000-0000-0000-0000-000000000002','T-P2','Project Two');
insert into public.project_members (project_id, profile_id, is_pm)
select '10000000-0000-0000-0000-000000000001', id, true from public.profiles where email='pm@test.local';
insert into public.project_members (project_id, profile_id)
select '10000000-0000-0000-0000-000000000001', id from public.profiles where email='pg@test.local';

-- git work evidence (written by the webhook with the service role)
insert into public.project_repos (id, project_id, provider, base_url, repo_path) values
 ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','gitlab','https://git.test.local','t/p1'),
 ('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000002','gitlab','https://git.test.local','t/p2');
insert into public.git_events (kind, external_key, project_repo_id, project_id, profile_id, actor_username, occurred_at)
select 'push', 'push:main:a', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', id, 'pg', now()
  from public.profiles where email='pg@test.local';
insert into public.git_events (kind, external_key, project_repo_id, project_id, profile_id, actor_username, occurred_at)
select 'merge', 'merge:1', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', id, 'pg2', now()
  from public.profiles where email='pg2@test.local';
insert into public.git_events (kind, external_key, project_repo_id, project_id, actor_username, occurred_at) values
 ('push', 'push:main:b', '20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 'stranger', now());

create temp table r(t text, v text, expect text) on commit drop;
grant all on r to authenticated;

-- ── PM ──
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}';
insert into r select 'PM is_pm_of P1', private.is_pm_of('10000000-0000-0000-0000-000000000001')::text, 'true';
insert into r select 'PM is_pm_of P2', private.is_pm_of('10000000-0000-0000-0000-000000000002')::text, 'false';
insert into r select 'PM sees git events of own project', count(*)::text, '2' from public.git_events
  where project_repo_id::text like '20000000-%';
do $$ begin
  insert into public.project_members (project_id, profile_id)
  select '10000000-0000-0000-0000-000000000001', id from public.profiles where email='pg2@test.local';
  insert into r values ('PM adds member to own project','ok','ok');
exception when others then insert into r values ('PM adds member to own project','blocked: '||sqlerrm,'ok'); end $$;
do $$ begin
  insert into public.project_members (project_id, profile_id)
  select '10000000-0000-0000-0000-000000000002', id from public.profiles where email='pg2@test.local';
  insert into r values ('PM adds member to other project','allowed','blocked');
exception when others then insert into r values ('PM adds member to other project','blocked','blocked'); end $$;
do $$ begin
  update public.project_members set is_pm = true
   where project_id='10000000-0000-0000-0000-000000000001'
     and profile_id=(select id from public.profiles where email='pg@test.local');
  insert into r values ('PM promotes member to PM','allowed','blocked');
exception when others then insert into r values ('PM promotes member to PM','blocked','blocked'); end $$;
do $$ begin
  insert into public.project_tasks (project_id, task_code, title) values ('10000000-0000-0000-0000-000000000001','1.1','Task');
  insert into r values ('PM adds task to own project','ok','ok');
exception when others then insert into r values ('PM adds task to own project','blocked: '||sqlerrm,'ok'); end $$;
do $$ begin
  insert into public.project_tasks (project_id, task_code, title) values ('10000000-0000-0000-0000-000000000002','1.1','Task');
  insert into r values ('PM adds task to other project','allowed','blocked');
exception when others then insert into r values ('PM adds task to other project','blocked','blocked'); end $$;
update public.projects set name = 'hacked' where id = '10000000-0000-0000-0000-000000000001';
insert into r select 'PM edits project master', case when name='hacked' then 'allowed' else 'blocked' end, 'blocked'
  from public.projects where id='10000000-0000-0000-0000-000000000001';
do $$ begin
  insert into public.holidays values ('2099-01-01','x');
  insert into r values ('PM adds holiday','allowed','blocked');
exception when others then insert into r values ('PM adds holiday','blocked','blocked'); end $$;

-- ── PG ──
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}';
insert into r select 'PG reads projects', count(*)::text, '2' from public.projects where code like 'T-P%';
do $$ begin
  insert into public.project_tasks (project_id, task_code, title) values ('10000000-0000-0000-0000-000000000001','9.9','x');
  insert into r values ('PG adds task','allowed','blocked');
exception when others then insert into r values ('PG adds task','blocked','blocked'); end $$;
do $$ begin
  insert into public.git_identities (profile_id, provider, username)
  values ((select private.current_profile_id()), 'github', 'me');
  insert into r values ('PG links own git account','allowed','blocked');
exception when others then insert into r values ('PG links own git account','blocked','blocked'); end $$;
do $$ begin
  insert into public.git_identities (profile_id, provider, username)
  select id, 'gitlab', 'other' from public.profiles where email='pg2@test.local';
  insert into r values ('PG links git account for other','allowed','blocked');
exception when others then insert into r values ('PG links git account for other','blocked','blocked'); end $$;
insert into r select 'PG sees own git events only', count(*)::text, '1' from public.git_events
  where project_repo_id::text like '20000000-%';
do $$ begin
  insert into public.git_events (kind, external_key, project_repo_id, project_id, occurred_at)
  values ('push', 'push:main:fake', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', now());
  insert into r values ('PG inserts git event','allowed','blocked');
exception when others then insert into r values ('PG inserts git event','blocked','blocked'); end $$;
with u as (
  update public.git_events set profile_id = (select private.current_profile_id())
   where actor_username = 'stranger' returning 1)
insert into r select 'PG claims unowned git event', count(*)::text, '0' from u;

-- ── Admin ──
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}';
do $$ begin
  insert into public.git_identities (profile_id, provider, username)
  select id, 'github', 'pg-gh' from public.profiles where email='pg@test.local';
  insert into r values ('Admin links git account','ok','ok');
exception when others then insert into r values ('Admin links git account','blocked: '||sqlerrm,'ok'); end $$;
insert into r select 'Admin sees all git identities', count(*)::text, '1' from public.git_identities gi
  join public.profiles p on p.id = gi.profile_id where p.email like '%@test.local';
do $$ begin
  update public.project_members set is_pm = true
   where project_id='10000000-0000-0000-0000-000000000001'
     and profile_id=(select id from public.profiles where email='pg@test.local');
  insert into r values ('Admin assigns PM','ok','ok');
exception when others then insert into r values ('Admin assigns PM','blocked: '||sqlerrm,'ok'); end $$;

reset role;
select t, v, expect, case when v = expect then 'PASS' else 'FAIL' end as result from r;
rollback;
