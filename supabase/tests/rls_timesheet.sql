-- Timesheet entries + save_timesheet_day() + audit (no triggers). Transaction + rollback.
begin;
insert into public.profiles (id, auth_user_id, email, full_name, role) values
 ('40000000-0000-0000-0000-000000000001', null, 'ta@test.local', 'TA', 'pg'),
 ('40000000-0000-0000-0000-000000000002', null, 'tb@test.local', 'TB', 'pg'),
 ('40000000-0000-0000-0000-000000000003', null, 'tpm@test.local', 'TPM', 'pm');
insert into auth.users (id, email, aud, role) values
 ('00000000-0000-0000-0000-0000000000e1','ta@test.local','authenticated','authenticated'),
 ('00000000-0000-0000-0000-0000000000e2','tb@test.local','authenticated','authenticated'),
 ('00000000-0000-0000-0000-0000000000e3','tpm@test.local','authenticated','authenticated');
update public.profiles set auth_user_id = '00000000-0000-0000-0000-0000000000e1' where id = '40000000-0000-0000-0000-000000000001';
update public.profiles set auth_user_id = '00000000-0000-0000-0000-0000000000e2' where id = '40000000-0000-0000-0000-000000000002';
update public.profiles set auth_user_id = '00000000-0000-0000-0000-0000000000e3' where id = '40000000-0000-0000-0000-000000000003';
insert into public.projects (id, code, name) values
 ('50000000-0000-0000-0000-000000000001','TS-1','TS One'),
 ('50000000-0000-0000-0000-000000000002','TS-2','TS Two');
insert into public.project_tasks (id, project_id, task_code, title) values
 ('60000000-0000-0000-0000-000000000001','50000000-0000-0000-0000-000000000001','1.1','T'),
 ('60000000-0000-0000-0000-000000000002','50000000-0000-0000-0000-000000000002','1.1','T other');
insert into public.project_members (project_id, profile_id, is_pm) values
 ('50000000-0000-0000-0000-000000000001','40000000-0000-0000-0000-000000000003', true);

create temp table r(t text, v text, expect text) on commit drop;
grant all on r to authenticated;
set local role authenticated;

-- A
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}';
do $$ begin
  insert into public.timesheet_entries (profile_id, work_date, entry_type, project_id, hours)
  values ('40000000-0000-0000-0000-000000000001','2026-11-18','work','50000000-0000-0000-0000-000000000001',8);
  insert into r values ('A direct insert','allowed','blocked');
exception when others then insert into r values ('A direct insert','blocked','blocked'); end $$;
select count(*) from public.save_timesheet_day('2026-11-18', '[
  {"entry_type":"work","project_id":"50000000-0000-0000-0000-000000000001","task_id":"60000000-0000-0000-0000-000000000001","hours":6,"source":"accepted_draft"},
  {"entry_type":"work","project_id":"50000000-0000-0000-0000-000000000002","hours":2}
]'::jsonb);
insert into r select 'A saved rows', count(*)::text, '2' from public.timesheet_entries where work_date='2026-11-18';
do $$ begin
  perform public.save_timesheet_day('2026-11-19', '[{"entry_type":"work","project_id":"50000000-0000-0000-0000-000000000001","hours":20},{"entry_type":"leave","leave_type":"sick","hours":8}]'::jsonb);
  insert into r values ('A > 24h','allowed','blocked');
exception when others then insert into r values ('A > 24h','blocked','blocked'); end $$;
do $$ begin
  perform public.save_timesheet_day('2026-11-19', '[{"entry_type":"work","project_id":"50000000-0000-0000-0000-000000000001","task_id":"60000000-0000-0000-0000-000000000002","hours":8}]'::jsonb);
  insert into r values ('A task of other project','allowed','blocked');
exception when others then insert into r values ('A task of other project','blocked','blocked'); end $$;
do $$ begin
  perform public.save_timesheet_day('2026-11-19', '[{"entry_type":"work","project_id":"50000000-0000-0000-0000-000000000001","hours":2.3}]'::jsonb);
  insert into r values ('A 2.3h (not 0.5 step)','allowed','blocked');
exception when others then insert into r values ('A 2.3h (not 0.5 step)','blocked','blocked'); end $$;
-- edit: keep the 6h row (change to 7), drop the 2h row, add 1h leave
select count(*) from public.save_timesheet_day('2026-11-18', (
  select jsonb_build_array(
    jsonb_build_object('id', id, 'entry_type','work','project_id', project_id, 'task_id', task_id, 'hours', 7),
    jsonb_build_object('entry_type','leave','leave_type','personal','hours',1))
  from public.timesheet_entries where work_date='2026-11-18' and hours = 6));
insert into r select 'A after edit (hours)', string_agg(hours::text, ',' order by hours), '1.0,7.0' from public.timesheet_entries where work_date='2026-11-18';

-- B
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e2","role":"authenticated"}';
insert into r select 'B sees A entries', count(*)::text, '0' from public.timesheet_entries;
insert into r select 'B sees audit', count(*)::text, '0' from public.audit_log;

-- PM of TS-1 sees A's TS-1 row only
set local request.jwt.claims = '{"sub":"00000000-0000-0000-0000-0000000000e3","role":"authenticated"}';
insert into r select 'PM sees own-project rows', count(*)::text, '1' from public.timesheet_entries;

reset role;
insert into r select 'audit rows (2 insert, 1 update, 1 delete, 1 insert)',
  string_agg(action, ',' order by id), 'insert,insert,delete,update,insert'
  from public.audit_log where changed_by = '40000000-0000-0000-0000-000000000001';
select t, v, expect, case when v = expect then 'PASS' else 'FAIL' end as result from r;
rollback;
