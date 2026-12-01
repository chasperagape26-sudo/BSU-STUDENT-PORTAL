begin;

create table if not exists public.bsu_portal_profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  university_id text unique,
  role text not null default 'student'
    check (role in ('student', 'teacher', 'faculty_staff', 'admin')),
  status text not null default 'pending'
    check (status in ('pending', 'active', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bsu_portal_registration_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  full_name text not null,
  requested_university_id text not null,
  requested_role text not null
    check (requested_role in ('student', 'teacher', 'faculty_staff')),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'denied')),
  reviewed_by uuid references public.bsu_portal_profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists bsu_portal_registration_status_created_idx
  on public.bsu_portal_registration_requests (status, created_at desc);

create or replace function public.bsu_portal_is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.bsu_portal_profiles p
    where p.id = (select auth.uid())
      and p.role = 'admin'
      and p.status = 'active'
  );
$$;

revoke all on function public.bsu_portal_is_admin() from PUBLIC, anon;
grant execute on function public.bsu_portal_is_admin() to authenticated;

create or replace function public.bsu_portal_normalize_profile_fields()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.full_name := left(btrim(coalesce(new.full_name, '')), 120);
  new.university_id := nullif(upper(btrim(coalesce(new.university_id, ''))), '');
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists bsu_portal_profiles_normalize_fields on public.bsu_portal_profiles;
create trigger bsu_portal_profiles_normalize_fields
before insert or update on public.bsu_portal_profiles
for each row execute function public.bsu_portal_normalize_profile_fields();

create or replace function public.bsu_portal_handle_auth_user_created()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  submitted_name text;
  submitted_id text;
  submitted_role text;
begin
  if new.raw_user_meta_data ->> 'portal_source' is distinct from 'bsu-student-portal' then
    return new;
  end if;

  submitted_name := left(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 120);
  submitted_id := left(upper(btrim(coalesce(new.raw_user_meta_data ->> 'requested_university_id', ''))), 64);
  submitted_role := new.raw_user_meta_data ->> 'requested_role';

  insert into public.bsu_portal_profiles (id, full_name)
  values (new.id, submitted_name);

  if submitted_name <> ''
     and submitted_id <> ''
     and submitted_role in ('student', 'teacher', 'faculty_staff') then
    insert into public.bsu_portal_registration_requests (
      user_id,
      full_name,
      requested_university_id,
      requested_role
    )
    values (new.id, submitted_name, submitted_id, submitted_role);
  end if;

  return new;
end;
$$;

revoke all on function public.bsu_portal_handle_auth_user_created() from PUBLIC, anon, authenticated;

drop trigger if exists bsu_portal_on_auth_user_created on auth.users;
create trigger bsu_portal_on_auth_user_created
after insert on auth.users
for each row execute function public.bsu_portal_handle_auth_user_created();

alter table public.bsu_portal_profiles enable row level security;
alter table public.bsu_portal_registration_requests enable row level security;

revoke all on public.bsu_portal_profiles from PUBLIC, anon, authenticated;
revoke all on public.bsu_portal_registration_requests from PUBLIC, anon, authenticated;
grant select, update on public.bsu_portal_profiles to authenticated;
grant select, update on public.bsu_portal_registration_requests to authenticated;
grant all on public.bsu_portal_profiles to service_role;
grant all on public.bsu_portal_registration_requests to service_role;

drop policy if exists "BSU portal users read own profile" on public.bsu_portal_profiles;
create policy "BSU portal users read own profile"
  on public.bsu_portal_profiles for select to authenticated
  using (id = (select auth.uid()));

drop policy if exists "BSU portal admins read profiles" on public.bsu_portal_profiles;
create policy "BSU portal admins read profiles"
  on public.bsu_portal_profiles for select to authenticated
  using (public.bsu_portal_is_admin());

drop policy if exists "BSU portal admins update profiles" on public.bsu_portal_profiles;
create policy "BSU portal admins update profiles"
  on public.bsu_portal_profiles for update to authenticated
  using (public.bsu_portal_is_admin())
  with check (public.bsu_portal_is_admin());

drop policy if exists "BSU portal users read own request" on public.bsu_portal_registration_requests;
create policy "BSU portal users read own request"
  on public.bsu_portal_registration_requests for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "BSU portal admins read requests" on public.bsu_portal_registration_requests;
create policy "BSU portal admins read requests"
  on public.bsu_portal_registration_requests for select to authenticated
  using (public.bsu_portal_is_admin());

drop policy if exists "BSU portal admins update requests" on public.bsu_portal_registration_requests;
create policy "BSU portal admins update requests"
  on public.bsu_portal_registration_requests for update to authenticated
  using (public.bsu_portal_is_admin())
  with check (public.bsu_portal_is_admin());

commit;
