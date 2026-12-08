-- Keep RLS helpers out of the PostgREST-exposed schema (no /rpc/ endpoints).
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

alter function public.current_profile_id() set schema private;
alter function public.current_app_role() set schema private;
alter function public.is_admin() set schema private;

create or replace function private.is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce((select private.current_app_role()) = 'admin', false) $$;

create or replace function public.profiles_guard_columns()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if (select auth.uid()) is null or private.is_admin() then return new; end if;
  if new.id is distinct from old.id
  or new.auth_user_id is distinct from old.auth_user_id
  or new.emp_code is distinct from old.emp_code
  or new.full_name is distinct from old.full_name
  or new.email is distinct from old.email
  or new.team is distinct from old.team
  or new.role is distinct from old.role
  or new.active is distinct from old.active then
    raise exception 'only admin can change this profile field' using errcode = '42501';
  end if;
  return new;
end $$;
