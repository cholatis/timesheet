-- RLS / grants test for profiles (no triggers; Admin-created accounts only). Transaction + rollback.
-- Every row should PASS. Run after supabase/pending/no_triggers_audit_save_day.sql.
begin;
insert into public.profiles (email, full_name, role, emp_code) values
 ('B@test.local','Bee Pre','sa','E002'),
 ('a@test.local','Aye','pg','E001');
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
 ('00000000-0000-0000-0000-00000000000a','a@test.local','{"name":"Aye"}','authenticated','authenticated'),
 ('00000000-0000-0000-0000-00000000000b','b@test.local','{"name":"Bee MS"}','authenticated','authenticated'),
 ('00000000-0000-0000-0000-00000000000c','stranger@test.local','{}','authenticated','authenticated');
create temp table r(t text, v text, expect text) on commit drop;
grant all on r to authenticated;
insert into r select 'profiles not linked before first login', count(*)::text, '0' from public.profiles where email ilike '%@test.local' and auth_user_id is not null;

set local role authenticated;
-- B: first login links the pre-created profile
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated","email":"b@test.local","user_metadata":{"name":"Bee MS"}}';
select public.ensure_my_profile();
insert into r select 'B linked keeps role', private.current_app_role(), 'sa';
-- stranger: auth user without an Admin-created profile gets nothing
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated","email":"stranger@test.local"}';
insert into r select 'stranger gets no profile', coalesce(public.ensure_my_profile()::text, 'none'), 'none';
insert into r select 'stranger role', coalesce(private.current_app_role(), 'none'), 'none';
-- A: first login links the pre-created PG profile
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated","email":"a@test.local","user_metadata":{"name":"Aye"}}';
select public.ensure_my_profile();
select public.ensure_my_profile(); -- idempotent
insert into r select 'profiles after logins', count(*)::text, '2' from public.profiles where email ilike '%@test.local';
insert into r select 'A role', private.current_app_role(), 'pg';
insert into r select 'A is_admin', private.is_admin()::text, 'false';
do $$ begin
  update public.profiles set role='admin' where auth_user_id = auth.uid();
  insert into r values ('A self-promote','allowed','blocked');
exception when others then insert into r values ('A self-promote','blocked','blocked'); end $$;
update public.profiles set nickname='a-nick' where auth_user_id = auth.uid();
insert into r select 'A edits own nickname', nickname, 'a-nick' from public.profiles where auth_user_id = auth.uid();
update public.profiles set nickname='hack' where lower(email)='b@test.local';
insert into r select 'A edits other', coalesce((select nickname from public.profiles where lower(email)='b@test.local'),'blocked'), 'blocked';
do $$ begin
  insert into public.profiles(email,full_name) values ('x@test.local','X');
  insert into r values ('A inserts profile','allowed','blocked');
exception when others then insert into r values ('A inserts profile','blocked','blocked'); end $$;

reset role;
select t, v, expect, case when v = expect then 'PASS' else 'FAIL' end as result from r;
rollback;
