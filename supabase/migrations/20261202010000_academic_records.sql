begin;

create table if not exists public.bsu_portal_colleges (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (length(btrim(code)) between 2 and 24),
  name text not null unique check (length(btrim(name)) > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.bsu_portal_programs (
  id uuid primary key default gen_random_uuid(),
  college_id uuid not null references public.bsu_portal_colleges (id) on delete restrict,
  code text not null unique check (length(btrim(code)) between 2 and 32),
  name text not null check (length(btrim(name)) > 0),
  degree_level text not null default 'undergraduate'
    check (degree_level in ('certificate', 'undergraduate', 'graduate', 'doctorate')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id, college_id)
);

create table if not exists public.bsu_portal_academic_years (
  id uuid primary key default gen_random_uuid(),
  label text not null unique check (length(btrim(label)) between 4 and 16),
  starts_on date not null,
  ends_on date not null,
  status text not null default 'scheduled'
    check (status in ('scheduled', 'active', 'closed')),
  created_at timestamptz not null default now(),
  check (ends_on > starts_on)
);

create table if not exists public.bsu_portal_academic_terms (
  id uuid primary key default gen_random_uuid(),
  academic_year_id uuid not null references public.bsu_portal_academic_years (id) on delete restrict,
  name text not null check (name in ('First Semester', 'Second Semester', 'Summer')),
  starts_on date not null,
  ends_on date not null,
  enrollment_opens_at timestamptz,
  enrollment_closes_at timestamptz,
  status text not null default 'scheduled'
    check (status in ('scheduled', 'enrollment_open', 'in_progress', 'completed', 'cancelled')),
  created_at timestamptz not null default now(),
  unique (academic_year_id, name),
  check (ends_on > starts_on),
  check (enrollment_closes_at is null or enrollment_opens_at is null or enrollment_closes_at > enrollment_opens_at)
);

create table if not exists public.bsu_portal_courses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (length(btrim(code)) between 2 and 32),
  title text not null check (length(btrim(title)) > 0),
  description text,
  units numeric(4, 1) not null check (units > 0 and units <= 30),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.bsu_portal_student_records (
  user_id uuid primary key references public.bsu_portal_profiles (id) on delete restrict,
  college_id uuid references public.bsu_portal_colleges (id) on delete restrict,
  program_id uuid,
  year_level smallint check (year_level between 1 and 12),
  admission_year smallint check (admission_year between 1900 and 2200),
  phone text check (phone is null or length(phone) <= 40),
  address text check (address is null or length(address) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (program_id, college_id)
    references public.bsu_portal_programs (id, college_id) on delete restrict,
  check (program_id is null or college_id is not null)
);

create table if not exists public.bsu_portal_course_sections (
  id uuid primary key default gen_random_uuid(),
  term_id uuid not null references public.bsu_portal_academic_terms (id) on delete restrict,
  course_id uuid not null references public.bsu_portal_courses (id) on delete restrict,
  instructor_user_id uuid references public.bsu_portal_profiles (id) on delete set null,
  section_code text not null check (length(btrim(section_code)) between 1 and 32),
  room text check (room is null or length(room) <= 80),
  capacity smallint check (capacity is null or capacity > 0),
  status text not null default 'draft'
    check (status in ('draft', 'open', 'closed', 'cancelled')),
  created_at timestamptz not null default now(),
  unique (term_id, course_id, section_code)
);

create table if not exists public.bsu_portal_class_meetings (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references public.bsu_portal_course_sections (id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 7),
  starts_at time not null,
  ends_at time not null,
  room text check (room is null or length(room) <= 80),
  check (ends_at > starts_at),
  unique (section_id, weekday, starts_at, ends_at)
);

create table if not exists public.bsu_portal_enrollments (
  id uuid primary key default gen_random_uuid(),
  student_user_id uuid not null references public.bsu_portal_profiles (id) on delete restrict,
  term_id uuid not null references public.bsu_portal_academic_terms (id) on delete restrict,
  status text not null default 'pending'
    check (status in ('pending', 'enrolled', 'rejected', 'withdrawn', 'completed')),
  submitted_at timestamptz not null default now(),
  reviewed_by uuid references public.bsu_portal_profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (student_user_id, term_id)
);

create table if not exists public.bsu_portal_enrollment_courses (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null references public.bsu_portal_enrollments (id) on delete cascade,
  section_id uuid not null references public.bsu_portal_course_sections (id) on delete restrict,
  status text not null default 'registered'
    check (status in ('registered', 'waitlisted', 'dropped')),
  created_at timestamptz not null default now(),
  unique (enrollment_id, section_id)
);

create table if not exists public.bsu_portal_grade_records (
  id uuid primary key default gen_random_uuid(),
  enrollment_course_id uuid not null unique references public.bsu_portal_enrollment_courses (id) on delete cascade,
  final_grade numeric(3, 2) check (final_grade between 1.00 and 5.00),
  status text not null default 'ongoing'
    check (status in ('ongoing', 'posted', 'incomplete', 'withdrawn')),
  remarks text check (remarks is null or length(remarks) <= 1000),
  posted_by uuid references public.bsu_portal_profiles (id) on delete set null,
  posted_at timestamptz,
  created_at timestamptz not null default now(),
  check (status <> 'posted' or final_grade is not null)
);

create table if not exists public.bsu_portal_requirement_types (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (length(btrim(code)) between 2 and 32),
  name text not null check (length(btrim(name)) > 0),
  description text,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.bsu_portal_student_requirements (
  id uuid primary key default gen_random_uuid(),
  student_user_id uuid not null references public.bsu_portal_profiles (id) on delete cascade,
  requirement_type_id uuid not null references public.bsu_portal_requirement_types (id) on delete restrict,
  term_id uuid references public.bsu_portal_academic_terms (id) on delete restrict,
  status text not null default 'pending'
    check (status in ('pending', 'submitted', 'complete', 'rejected', 'waived')),
  due_at timestamptz,
  student_note text check (student_note is null or length(student_note) <= 1000),
  verified_by uuid references public.bsu_portal_profiles (id) on delete set null,
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists bsu_portal_programs_college_idx
  on public.bsu_portal_programs (college_id);
create index if not exists bsu_portal_terms_year_dates_idx
  on public.bsu_portal_academic_terms (academic_year_id, starts_on desc);
create index if not exists bsu_portal_sections_term_status_idx
  on public.bsu_portal_course_sections (term_id, status);
create index if not exists bsu_portal_sections_instructor_idx
  on public.bsu_portal_course_sections (instructor_user_id, term_id);
create index if not exists bsu_portal_enrollments_student_term_idx
  on public.bsu_portal_enrollments (student_user_id, term_id);
create index if not exists bsu_portal_enrollment_courses_section_idx
  on public.bsu_portal_enrollment_courses (section_id);
create index if not exists bsu_portal_requirements_student_term_idx
  on public.bsu_portal_student_requirements (student_user_id, term_id, status);
create unique index if not exists bsu_portal_student_requirements_without_term_unique
  on public.bsu_portal_student_requirements (student_user_id, requirement_type_id)
  where term_id is null;
create unique index if not exists bsu_portal_student_requirements_per_term_unique
  on public.bsu_portal_student_requirements (student_user_id, requirement_type_id, term_id)
  where term_id is not null;

create or replace function public.bsu_portal_touch_student_record()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.bsu_portal_touch_student_record() from PUBLIC, anon, authenticated;

drop trigger if exists bsu_portal_student_record_updated_at on public.bsu_portal_student_records;
create trigger bsu_portal_student_record_updated_at
before update on public.bsu_portal_student_records
for each row execute function public.bsu_portal_touch_student_record();

create or replace function public.bsu_portal_is_active_user()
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
      and p.status = 'active'
  );
$$;

revoke all on function public.bsu_portal_is_active_user() from PUBLIC, anon;
grant execute on function public.bsu_portal_is_active_user() to authenticated;

alter table public.bsu_portal_colleges enable row level security;
alter table public.bsu_portal_programs enable row level security;
alter table public.bsu_portal_academic_years enable row level security;
alter table public.bsu_portal_academic_terms enable row level security;
alter table public.bsu_portal_courses enable row level security;
alter table public.bsu_portal_student_records enable row level security;
alter table public.bsu_portal_course_sections enable row level security;
alter table public.bsu_portal_class_meetings enable row level security;
alter table public.bsu_portal_enrollments enable row level security;
alter table public.bsu_portal_enrollment_courses enable row level security;
alter table public.bsu_portal_grade_records enable row level security;
alter table public.bsu_portal_requirement_types enable row level security;
alter table public.bsu_portal_student_requirements enable row level security;

revoke all on public.bsu_portal_colleges from PUBLIC, anon, authenticated;
revoke all on public.bsu_portal_programs from PUBLIC, anon, authenticated;
revoke all on public.bsu_portal_academic_years from PUBLIC, anon, authenticated;
revoke all on public.bsu_portal_academic_terms from PUBLIC, anon, authenticated;
revoke all on public.bsu_portal_courses from PUBLIC, anon, authenticated;
revoke all on public.bsu_portal_student_records from PUBLIC, anon, authenticated;
revoke all on public.bsu_portal_course_sections from PUBLIC, anon, authenticated;
revoke all on public.bsu_portal_class_meetings from PUBLIC, anon, authenticated;
revoke all on public.bsu_portal_enrollments from PUBLIC, anon, authenticated;
revoke all on public.bsu_portal_enrollment_courses from PUBLIC, anon, authenticated;
revoke all on public.bsu_portal_grade_records from PUBLIC, anon, authenticated;
revoke all on public.bsu_portal_requirement_types from PUBLIC, anon, authenticated;
revoke all on public.bsu_portal_student_requirements from PUBLIC, anon, authenticated;

grant select, insert, update, delete on public.bsu_portal_colleges to authenticated;
grant select, insert, update, delete on public.bsu_portal_programs to authenticated;
grant select, insert, update, delete on public.bsu_portal_academic_years to authenticated;
grant select, insert, update, delete on public.bsu_portal_academic_terms to authenticated;
grant select, insert, update, delete on public.bsu_portal_courses to authenticated;
grant select, update (phone, address) on public.bsu_portal_student_records to authenticated;
grant select, insert, update, delete on public.bsu_portal_course_sections to authenticated;
grant select, insert, update, delete on public.bsu_portal_class_meetings to authenticated;
grant select, insert, update, delete on public.bsu_portal_enrollments to authenticated;
grant select, insert, update, delete on public.bsu_portal_enrollment_courses to authenticated;
grant select, insert, update, delete on public.bsu_portal_grade_records to authenticated;
grant select, insert, update, delete on public.bsu_portal_requirement_types to authenticated;
grant select, insert, update, delete on public.bsu_portal_student_requirements to authenticated;

grant all on public.bsu_portal_colleges to service_role;
grant all on public.bsu_portal_programs to service_role;
grant all on public.bsu_portal_academic_years to service_role;
grant all on public.bsu_portal_academic_terms to service_role;
grant all on public.bsu_portal_courses to service_role;
grant all on public.bsu_portal_student_records to service_role;
grant all on public.bsu_portal_course_sections to service_role;
grant all on public.bsu_portal_class_meetings to service_role;
grant all on public.bsu_portal_enrollments to service_role;
grant all on public.bsu_portal_enrollment_courses to service_role;
grant all on public.bsu_portal_grade_records to service_role;
grant all on public.bsu_portal_requirement_types to service_role;
grant all on public.bsu_portal_student_requirements to service_role;

drop policy if exists "BSU portal users read active colleges" on public.bsu_portal_colleges;
create policy "BSU portal users read active colleges"
  on public.bsu_portal_colleges for select to authenticated
  using (public.bsu_portal_is_active_user() and (is_active or public.bsu_portal_is_admin()));
drop policy if exists "BSU portal admins manage colleges" on public.bsu_portal_colleges;
create policy "BSU portal admins manage colleges"
  on public.bsu_portal_colleges for all to authenticated
  using (public.bsu_portal_is_admin())
  with check (public.bsu_portal_is_admin());

drop policy if exists "BSU portal users read active programs" on public.bsu_portal_programs;
create policy "BSU portal users read active programs"
  on public.bsu_portal_programs for select to authenticated
  using (public.bsu_portal_is_active_user() and (is_active or public.bsu_portal_is_admin()));
drop policy if exists "BSU portal admins manage programs" on public.bsu_portal_programs;
create policy "BSU portal admins manage programs"
  on public.bsu_portal_programs for all to authenticated
  using (public.bsu_portal_is_admin())
  with check (public.bsu_portal_is_admin());

drop policy if exists "BSU portal users read academic years" on public.bsu_portal_academic_years;
create policy "BSU portal users read academic years"
  on public.bsu_portal_academic_years for select to authenticated
  using (public.bsu_portal_is_active_user());
drop policy if exists "BSU portal admins manage academic years" on public.bsu_portal_academic_years;
create policy "BSU portal admins manage academic years"
  on public.bsu_portal_academic_years for all to authenticated
  using (public.bsu_portal_is_admin())
  with check (public.bsu_portal_is_admin());

drop policy if exists "BSU portal users read academic terms" on public.bsu_portal_academic_terms;
create policy "BSU portal users read academic terms"
  on public.bsu_portal_academic_terms for select to authenticated
  using (public.bsu_portal_is_active_user());
drop policy if exists "BSU portal admins manage academic terms" on public.bsu_portal_academic_terms;
create policy "BSU portal admins manage academic terms"
  on public.bsu_portal_academic_terms for all to authenticated
  using (public.bsu_portal_is_admin())
  with check (public.bsu_portal_is_admin());

drop policy if exists "BSU portal users read active courses" on public.bsu_portal_courses;
create policy "BSU portal users read active courses"
  on public.bsu_portal_courses for select to authenticated
  using (public.bsu_portal_is_active_user() and (is_active or public.bsu_portal_is_admin()));
drop policy if exists "BSU portal admins manage courses" on public.bsu_portal_courses;
create policy "BSU portal admins manage courses"
  on public.bsu_portal_courses for all to authenticated
  using (public.bsu_portal_is_admin())
  with check (public.bsu_portal_is_admin());

drop policy if exists "BSU portal users read own student record" on public.bsu_portal_student_records;
create policy "BSU portal users read own student record"
  on public.bsu_portal_student_records for select to authenticated
  using (
    public.bsu_portal_is_active_user()
    and (user_id = (select auth.uid()) or public.bsu_portal_is_admin())
  );
drop policy if exists "BSU portal users update own contact details" on public.bsu_portal_student_records;
create policy "BSU portal users update own contact details"
  on public.bsu_portal_student_records for update to authenticated
  using (public.bsu_portal_is_active_user() and user_id = (select auth.uid()))
  with check (public.bsu_portal_is_active_user() and user_id = (select auth.uid()));

drop policy if exists "BSU portal users read available sections" on public.bsu_portal_course_sections;
create policy "BSU portal users read available sections"
  on public.bsu_portal_course_sections for select to authenticated
  using (
    public.bsu_portal_is_active_user()
    and (
      status in ('open', 'closed')
      or instructor_user_id = (select auth.uid())
      or public.bsu_portal_is_admin()
    )
  );
drop policy if exists "BSU portal admins manage sections" on public.bsu_portal_course_sections;
create policy "BSU portal admins manage sections"
  on public.bsu_portal_course_sections for all to authenticated
  using (public.bsu_portal_is_admin())
  with check (public.bsu_portal_is_admin());

drop policy if exists "BSU portal users read available class meetings" on public.bsu_portal_class_meetings;
create policy "BSU portal users read available class meetings"
  on public.bsu_portal_class_meetings for select to authenticated
  using (
    exists (
      select 1
      from public.bsu_portal_course_sections s
      where s.id = section_id
        and public.bsu_portal_is_active_user()
        and (s.status in ('open', 'closed') or s.instructor_user_id = (select auth.uid()) or public.bsu_portal_is_admin())
    )
  );
drop policy if exists "BSU portal admins manage class meetings" on public.bsu_portal_class_meetings;
create policy "BSU portal admins manage class meetings"
  on public.bsu_portal_class_meetings for all to authenticated
  using (public.bsu_portal_is_admin())
  with check (public.bsu_portal_is_admin());

drop policy if exists "BSU portal students read own enrollments" on public.bsu_portal_enrollments;
create policy "BSU portal students read own enrollments"
  on public.bsu_portal_enrollments for select to authenticated
  using (
    public.bsu_portal_is_active_user()
    and (student_user_id = (select auth.uid()) or public.bsu_portal_is_admin())
  );
drop policy if exists "BSU portal admins manage enrollments" on public.bsu_portal_enrollments;
create policy "BSU portal admins manage enrollments"
  on public.bsu_portal_enrollments for all to authenticated
  using (public.bsu_portal_is_admin())
  with check (public.bsu_portal_is_admin());

drop policy if exists "BSU portal students read own enrollment courses" on public.bsu_portal_enrollment_courses;
create policy "BSU portal students read own enrollment courses"
  on public.bsu_portal_enrollment_courses for select to authenticated
  using (
    exists (
      select 1 from public.bsu_portal_enrollments e
      where e.id = enrollment_id
        and public.bsu_portal_is_active_user()
        and (e.student_user_id = (select auth.uid()) or public.bsu_portal_is_admin())
    )
  );
drop policy if exists "BSU portal admins manage enrollment courses" on public.bsu_portal_enrollment_courses;
create policy "BSU portal admins manage enrollment courses"
  on public.bsu_portal_enrollment_courses for all to authenticated
  using (public.bsu_portal_is_admin())
  with check (public.bsu_portal_is_admin());

drop policy if exists "BSU portal students read own grades" on public.bsu_portal_grade_records;
create policy "BSU portal students read own grades"
  on public.bsu_portal_grade_records for select to authenticated
  using (
    exists (
      select 1
      from public.bsu_portal_enrollment_courses ec
      join public.bsu_portal_enrollments e on e.id = ec.enrollment_id
      where ec.id = enrollment_course_id
        and public.bsu_portal_is_active_user()
        and (e.student_user_id = (select auth.uid()) or public.bsu_portal_is_admin())
    )
  );
drop policy if exists "BSU portal admins manage grades" on public.bsu_portal_grade_records;
create policy "BSU portal admins manage grades"
  on public.bsu_portal_grade_records for all to authenticated
  using (public.bsu_portal_is_admin())
  with check (public.bsu_portal_is_admin());

drop policy if exists "BSU portal users read active requirement types" on public.bsu_portal_requirement_types;
create policy "BSU portal users read active requirement types"
  on public.bsu_portal_requirement_types for select to authenticated
  using (public.bsu_portal_is_active_user() and (is_active or public.bsu_portal_is_admin()));
drop policy if exists "BSU portal admins manage requirement types" on public.bsu_portal_requirement_types;
create policy "BSU portal admins manage requirement types"
  on public.bsu_portal_requirement_types for all to authenticated
  using (public.bsu_portal_is_admin())
  with check (public.bsu_portal_is_admin());

drop policy if exists "BSU portal students read own requirements" on public.bsu_portal_student_requirements;
create policy "BSU portal students read own requirements"
  on public.bsu_portal_student_requirements for select to authenticated
  using (
    public.bsu_portal_is_active_user()
    and (student_user_id = (select auth.uid()) or public.bsu_portal_is_admin())
  );
drop policy if exists "BSU portal admins manage student requirements" on public.bsu_portal_student_requirements;
create policy "BSU portal admins manage student requirements"
  on public.bsu_portal_student_requirements for all to authenticated
  using (public.bsu_portal_is_admin())
  with check (public.bsu_portal_is_admin());

commit;
