-- Email/password login, accounts created by Admin only (2026-11-20):
-- ensure_my_profile() now only LINKS a pre-created active profile by email.
-- It never creates a profile, so an unknown auth user gets no access.
create or replace function public.ensure_my_profile()
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_email text := lower(nullif(auth.jwt() ->> 'email', ''));
  v_id    uuid;
begin
  if v_uid is null or v_email is null then
    return null;
  end if;
  select id into v_id from public.profiles where auth_user_id = v_uid;
  if v_id is not null then
    return v_id;
  end if;
  update public.profiles set auth_user_id = v_uid, updated_at = now()
   where lower(email) = v_email and auth_user_id is null
  returning id into v_id;
  return v_id;
end $$;
