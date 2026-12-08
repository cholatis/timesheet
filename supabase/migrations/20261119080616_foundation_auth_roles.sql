-- Phase 1: Foundation — roles, profiles, auth trigger, role helpers.
create or replace function public.to_work_date(ts timestamptz)
returns date language sql immutable set search_path = ''
as $$ select (ts at time zone 'Asia/Bangkok')::date $$;

create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = ''
as $$ begin new.updated_at := now(); return new; end $$;

create table public.roles (
  code text primary key check (code ~ '^[a-z][a-z0-9_]*$'),
  name text not null,
  sort_order int not null default 0
);
insert into public.roles (code, name, sort_order) values
  ('admin','Admin',1),('pm','Project Manager',2),('sa','System Analyst',3),('pg','Programmer',4);

create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users (id) on delete set null,
  emp_code text unique,
  full_name text not null,
  nickname text,
  email text not null,
  team text,
  role text not null default 'pg' references public.roles (code),
  active boolean not null default true,
  notify_email boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index profiles_email_lower_key on public.profiles (lower(email));
create index profiles_role_idx on public.profiles (role) where active;
create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.current_profile_id()
returns uuid language sql stable security definer set search_path = ''
as $$ select p.id from public.profiles p where p.auth_user_id = (select auth.uid()) and p.active $$;

create or replace function public.current_app_role()
returns text language sql stable security definer set search_path = ''
as $$ select p.role from public.profiles p where p.auth_user_id = (select auth.uid()) and p.active $$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$ select coalesce((select public.current_app_role()) = 'admin', false) $$;

revoke execute on function public.current_profile_id() from public, anon;
revoke execute on function public.current_app_role() from public, anon;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.current_profile_id() to authenticated, service_role;
grant execute on function public.current_app_role() to authenticated, service_role;
grant execute on function public.is_admin() to authenticated, service_role;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_email text := lower(coalesce(new.email, new.raw_user_meta_data ->> 'email'));
  v_name text := coalesce(nullif(new.raw_user_meta_data ->> 'full_name',''), nullif(new.raw_user_meta_data ->> 'name',''), v_email);
begin
  if v_email is null then return new; end if;
  update public.profiles set auth_user_id = new.id
   where lower(email) = v_email and auth_user_id is null;
  if not found then
    insert into public.profiles (auth_user_id, email, full_name, role, active)
    values (new.id, v_email, coalesce(v_name, v_email), 'pg', true)
    on conflict do nothing;
  end if;
  return new;
exception when others then
  raise warning 'handle_new_user failed for %: %', v_email, sqlerrm;
  return new;
end $$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.profiles_guard_columns()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if (select auth.uid()) is null or public.is_admin() then return new; end if;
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
create trigger profiles_guard_columns before update on public.profiles
  for each row execute function public.profiles_guard_columns();

alter table public.roles enable row level security;
alter table public.profiles enable row level security;

create policy roles_select on public.roles for select to authenticated using (true);
create policy roles_admin_insert on public.roles for insert to authenticated with check ((select public.is_admin()));
create policy roles_admin_update on public.roles for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy roles_admin_delete on public.roles for delete to authenticated using ((select public.is_admin()));

create policy profiles_select on public.profiles for select to authenticated
  using (active or auth_user_id = (select auth.uid()) or (select public.is_admin()));
create policy profiles_update on public.profiles for update to authenticated
  using (auth_user_id = (select auth.uid()) or (select public.is_admin()))
  with check (auth_user_id = (select auth.uid()) or (select public.is_admin()));
create policy profiles_admin_insert on public.profiles for insert to authenticated with check ((select public.is_admin()));
create policy profiles_admin_delete on public.profiles for delete to authenticated using ((select public.is_admin()));
