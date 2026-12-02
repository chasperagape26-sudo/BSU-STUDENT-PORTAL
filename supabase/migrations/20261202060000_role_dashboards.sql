begin;

alter table public.bsu_portal_profiles
  add column if not exists department_name text,
  add column if not exists office_name text;

create table if not exists public.bsu_portal_staff_permissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.bsu_portal_profiles (id) on delete cascade,
  permission_code text not null check (permission_code in (
    'students.read',
    'enrollment.review',
    'academic_records.read',
    'documents.process',
    'faculty_directory.read',
    'announcements.manage',
    'calendar.manage',
    'finance.read',
    'reports.read'
  )),
  college_id uuid references public.bsu_portal_colleges (id) on delete cascade,
  assigned_by uuid references public.bsu_portal_profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index if not exists bsu_portal_staff_permissions_global_unique
  on public.bsu_portal_staff_permissions (user_id, permission_code)
  where college_id is null;
create unique index if not exists bsu_portal_staff_permissions_college_unique
  on public.bsu_portal_staff_permissions (user_id, permission_code, college_id)
  where college_id is not null;
create index if not exists bsu_portal_staff_permissions_user_idx
  on public.bsu_portal_staff_permissions (user_id, permission_code);

create table if not exists public.bsu_portal_attendance_records (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references public.bsu_portal_course_sections (id) on delete restrict,
  student_user_id uuid not null references public.bsu_portal_profiles (id) on delete restrict,
  class_meeting_id uuid not null references public.bsu_portal_class_meetings (id) on delete restrict,
  session_date date not null,
  status text not null check (status in ('present', 'absent', 'late')),
  note text check (note is null or length(note) <= 1000),
  marked_by uuid references public.bsu_portal_profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (section_id, student_user_id, class_meeting_id, session_date)
);

create table if not exists public.bsu_portal_section_assessments (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references public.bsu_portal_course_sections (id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 200),
  category text not null check (length(btrim(category)) between 1 and 80),
  max_points numeric(8, 2) not null check (max_points > 0),
  due_at timestamptz,
  created_by uuid references public.bsu_portal_profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bsu_portal_assessment_scores (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.bsu_portal_section_assessments (id) on delete cascade,
  enrollment_course_id uuid not null references public.bsu_portal_enrollment_courses (id) on delete cascade,
  earned_points numeric(8, 2) not null check (earned_points >= 0),
  entered_by uuid references public.bsu_portal_profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (assessment_id, enrollment_course_id)
);

create table if not exists public.bsu_portal_class_announcements (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references public.bsu_portal_course_sections (id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 240),
  body text not null check (length(btrim(body)) between 1 and 5000),
  status text not null default 'draft'
    check (status in ('draft', 'published', 'archived')),
  created_by uuid not null references public.bsu_portal_profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);

create table if not exists public.bsu_portal_admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references public.bsu_portal_profiles (id) on delete set null,
  action text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  resource_table text not null check (length(resource_table) <= 80),
  resource_id uuid,
  occurred_at timestamptz not null default now()
);

create index if not exists bsu_portal_attendance_section_date_idx
  on public.bsu_portal_attendance_records (section_id, session_date desc);
create index if not exists bsu_portal_attendance_student_date_idx
  on public.bsu_portal_attendance_records (student_user_id, session_date desc);
create index if not exists bsu_portal_assessments_section_idx
  on public.bsu_portal_section_assessments (section_id, created_at desc);
create index if not exists bsu_portal_scores_assessment_idx
  on public.bsu_portal_assessment_scores (assessment_id);
create index if not exists bsu_portal_class_announcements_section_idx
  on public.bsu_portal_class_announcements (section_id, status, published_at desc);
create index if not exists bsu_portal_admin_audit_actor_date_idx
  on public.bsu_portal_admin_audit_log (actor_user_id, occurred_at desc);

create or replace function public.bsu_portal_has_staff_permission(
  p_permission_code text,
  p_college_id uuid default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.bsu_portal_is_admin()
    or exists (
      select 1
      from public.bsu_portal_profiles p
      join public.bsu_portal_staff_permissions sp on sp.user_id = p.id
      where p.id = (select auth.uid())
        and p.role = 'faculty_staff'
        and p.status = 'active'
        and sp.permission_code = p_permission_code
        and (sp.college_id is null or sp.college_id = p_college_id)
    );
$$;

create or replace function public.bsu_portal_is_assigned_teacher(p_section_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.bsu_portal_profiles p
    join public.bsu_portal_course_sections s on s.instructor_user_id = p.id
    where p.id = (select auth.uid())
      and p.role = 'teacher'
      and p.status = 'active'
      and s.id = p_section_id
      and s.status <> 'cancelled'
  );
$$;

create or replace function public.bsu_portal_is_teacher_for_student(p_student_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.bsu_portal_profiles p
    join public.bsu_portal_course_sections s on s.instructor_user_id = p.id
    join public.bsu_portal_enrollment_courses ec on ec.section_id = s.id
    join public.bsu_portal_enrollments e on e.id = ec.enrollment_id
    where p.id = (select auth.uid())
      and p.role = 'teacher'
      and p.status = 'active'
      and s.status <> 'cancelled'
      and e.student_user_id = p_student_user_id
      and e.status in ('enrolled', 'completed')
      and ec.status = 'registered'
  );
$$;

create or replace function public.bsu_portal_is_teacher_for_enrollment(p_enrollment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.bsu_portal_profiles p
    join public.bsu_portal_course_sections s on s.instructor_user_id = p.id
    join public.bsu_portal_enrollment_courses ec on ec.section_id = s.id
    join public.bsu_portal_enrollments e on e.id = ec.enrollment_id
    where p.id = (select auth.uid())
      and p.role = 'teacher'
      and p.status = 'active'
      and s.status <> 'cancelled'
      and ec.enrollment_id = p_enrollment_id
      and ec.status = 'registered'
      and e.status in ('enrolled', 'completed')
  );
$$;

create or replace function public.bsu_portal_is_teacher_for_enrollment_course(p_enrollment_course_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.bsu_portal_profiles p
    join public.bsu_portal_course_sections s on s.instructor_user_id = p.id
    join public.bsu_portal_enrollment_courses ec on ec.section_id = s.id
    join public.bsu_portal_enrollments e on e.id = ec.enrollment_id
    where p.id = (select auth.uid())
      and p.role = 'teacher'
      and p.status = 'active'
      and s.status <> 'cancelled'
      and ec.id = p_enrollment_course_id
      and ec.status = 'registered'
      and e.status in ('enrolled', 'completed')
  );
$$;

create or replace function public.bsu_portal_staff_can_access_student(
  p_permission_code text,
  p_student_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.bsu_portal_is_admin()
    or exists (
      select 1
      from public.bsu_portal_student_records sr
      where sr.user_id = p_student_user_id
        and public.bsu_portal_has_staff_permission(p_permission_code, sr.college_id)
    );
$$;

revoke all on function public.bsu_portal_has_staff_permission(text, uuid) from PUBLIC, anon;
revoke all on function public.bsu_portal_is_assigned_teacher(uuid) from PUBLIC, anon;
revoke all on function public.bsu_portal_is_teacher_for_student(uuid) from PUBLIC, anon;
revoke all on function public.bsu_portal_is_teacher_for_enrollment(uuid) from PUBLIC, anon;
revoke all on function public.bsu_portal_is_teacher_for_enrollment_course(uuid) from PUBLIC, anon;
revoke all on function public.bsu_portal_staff_can_access_student(text, uuid) from PUBLIC, anon;
grant execute on function public.bsu_portal_has_staff_permission(text, uuid) to authenticated;
grant execute on function public.bsu_portal_is_assigned_teacher(uuid) to authenticated;
grant execute on function public.bsu_portal_is_teacher_for_student(uuid) to authenticated;
grant execute on function public.bsu_portal_is_teacher_for_enrollment(uuid) to authenticated;
grant execute on function public.bsu_portal_is_teacher_for_enrollment_course(uuid) to authenticated;
grant execute on function public.bsu_portal_staff_can_access_student(text, uuid) to authenticated;

drop policy if exists "BSU portal users read available sections" on public.bsu_portal_course_sections;
create policy "BSU portal users read available sections"
  on public.bsu_portal_course_sections for select to authenticated
  using (
    public.bsu_portal_is_active_user()
    and (
      (
        status in ('open', 'closed')
        and exists (
          select 1 from public.bsu_portal_profiles p
          where p.id = (select auth.uid()) and p.role = 'student'
        )
      )
      or public.bsu_portal_is_assigned_teacher(id)
      or public.bsu_portal_has_staff_permission('faculty_directory.read')
      or public.bsu_portal_is_admin()
    )
  );

drop policy if exists "BSU portal users read available class meetings" on public.bsu_portal_class_meetings;
create policy "BSU portal users read available class meetings"
  on public.bsu_portal_class_meetings for select to authenticated
  using (
    public.bsu_portal_is_active_user()
    and exists (
      select 1
      from public.bsu_portal_course_sections s
      where s.id = section_id
        and (
          (
            s.status in ('open', 'closed')
            and exists (
              select 1 from public.bsu_portal_profiles p
              where p.id = (select auth.uid()) and p.role = 'student'
            )
          )
          or public.bsu_portal_is_assigned_teacher(s.id)
          or public.bsu_portal_has_staff_permission('faculty_directory.read')
          or public.bsu_portal_is_admin()
        )
    )
  );

create or replace function public.bsu_portal_validate_attendance()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.bsu_portal_class_meetings cm
    where cm.id = new.class_meeting_id
      and cm.section_id = new.section_id
  ) then
    raise exception 'Attendance meeting must belong to the selected class section.';
  end if;

  if not exists (
    select 1
    from public.bsu_portal_enrollment_courses ec
    join public.bsu_portal_enrollments e on e.id = ec.enrollment_id
    where ec.section_id = new.section_id
      and ec.status = 'registered'
      and e.student_user_id = new.student_user_id
      and e.status = 'enrolled'
  ) then
    raise exception 'Attendance can only be recorded for an enrolled student in this class.';
  end if;

  if tg_op = 'INSERT' then
    new.marked_by := auth.uid();
  else
    new.marked_by := old.marked_by;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.bsu_portal_validate_assessment_score()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  assessment_section_id uuid;
  assessment_max_points numeric(8, 2);
begin
  select a.section_id, a.max_points
    into assessment_section_id, assessment_max_points
  from public.bsu_portal_section_assessments a
  where a.id = new.assessment_id;

  if assessment_section_id is null or not exists (
    select 1
    from public.bsu_portal_enrollment_courses ec
    join public.bsu_portal_enrollments e on e.id = ec.enrollment_id
    where ec.id = new.enrollment_course_id
      and ec.section_id = assessment_section_id
      and ec.status = 'registered'
      and e.status = 'enrolled'
  ) then
    raise exception 'Assessment scores can only be recorded for students enrolled in the assessment class.';
  end if;

  if new.earned_points > assessment_max_points then
    raise exception 'Earned points cannot exceed the assessment maximum.';
  end if;

  if tg_op = 'INSERT' then
    new.entered_by := auth.uid();
  else
    new.entered_by := old.entered_by;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.bsu_portal_write_admin_audit_log()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  affected_id uuid;
begin
  if tg_op = 'DELETE' then
    affected_id := old.id;
  else
    affected_id := new.id;
  end if;

  insert into public.bsu_portal_admin_audit_log (actor_user_id, action, resource_table, resource_id)
  values (auth.uid(), tg_op, tg_table_name, affected_id);

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.bsu_portal_validate_attendance() from PUBLIC, anon, authenticated;
revoke all on function public.bsu_portal_validate_assessment_score() from PUBLIC, anon, authenticated;
revoke all on function public.bsu_portal_write_admin_audit_log() from PUBLIC, anon, authenticated;

drop trigger if exists bsu_portal_attendance_validate on public.bsu_portal_attendance_records;
create trigger bsu_portal_attendance_validate
before insert or update on public.bsu_portal_attendance_records
for each row execute function public.bsu_portal_validate_attendance();

drop trigger if exists bsu_portal_assessment_score_validate on public.bsu_portal_assessment_scores;
create trigger bsu_portal_assessment_score_validate
before insert or update on public.bsu_portal_assessment_scores
for each row execute function public.bsu_portal_validate_assessment_score();

drop trigger if exists bsu_portal_assessment_updated_at on public.bsu_portal_section_assessments;
create trigger bsu_portal_assessment_updated_at
before update on public.bsu_portal_section_assessments
for each row execute function public.bsu_portal_touch_updated_at();

drop trigger if exists bsu_portal_attendance_audit on public.bsu_portal_attendance_records;
create trigger bsu_portal_attendance_audit
after insert or update or delete on public.bsu_portal_attendance_records
for each row execute function public.bsu_portal_write_admin_audit_log();

drop trigger if exists bsu_portal_assessment_audit on public.bsu_portal_section_assessments;
create trigger bsu_portal_assessment_audit
after insert or update or delete on public.bsu_portal_section_assessments
for each row execute function public.bsu_portal_write_admin_audit_log();

drop trigger if exists bsu_portal_score_audit on public.bsu_portal_assessment_scores;
create trigger bsu_portal_score_audit
after insert or update or delete on public.bsu_portal_assessment_scores
for each row execute function public.bsu_portal_write_admin_audit_log();

drop trigger if exists bsu_portal_class_announcement_audit on public.bsu_portal_class_announcements;
create trigger bsu_portal_class_announcement_audit
after insert or update or delete on public.bsu_portal_class_announcements
for each row execute function public.bsu_portal_write_admin_audit_log();

drop trigger if exists bsu_portal_class_announcement_updated_at on public.bsu_portal_class_announcements;
create trigger bsu_portal_class_announcement_updated_at
before update on public.bsu_portal_class_announcements
for each row execute function public.bsu_portal_touch_updated_at();

drop trigger if exists bsu_portal_staff_permission_audit on public.bsu_portal_staff_permissions;
create trigger bsu_portal_staff_permission_audit
after insert or update or delete on public.bsu_portal_staff_permissions
for each row execute function public.bsu_portal_write_admin_audit_log();

drop trigger if exists bsu_portal_enrollment_audit on public.bsu_portal_enrollments;
create trigger bsu_portal_enrollment_audit
after update on public.bsu_portal_enrollments
for each row execute function public.bsu_portal_write_admin_audit_log();

drop trigger if exists bsu_portal_document_request_audit on public.bsu_portal_document_requests;
create trigger bsu_portal_document_request_audit
after update on public.bsu_portal_document_requests
for each row execute function public.bsu_portal_write_admin_audit_log();

drop trigger if exists bsu_portal_announcement_audit on public.bsu_portal_announcements;
create trigger bsu_portal_announcement_audit
after insert or update or delete on public.bsu_portal_announcements
for each row execute function public.bsu_portal_write_admin_audit_log();

drop trigger if exists bsu_portal_calendar_event_audit on public.bsu_portal_calendar_events;
create trigger bsu_portal_calendar_event_audit
after insert or update or delete on public.bsu_portal_calendar_events
for each row execute function public.bsu_portal_write_admin_audit_log();

alter table public.bsu_portal_staff_permissions enable row level security;
alter table public.bsu_portal_attendance_records enable row level security;
alter table public.bsu_portal_section_assessments enable row level security;
alter table public.bsu_portal_assessment_scores enable row level security;
alter table public.bsu_portal_class_announcements enable row level security;
alter table public.bsu_portal_admin_audit_log enable row level security;

revoke all on public.bsu_portal_staff_permissions from PUBLIC, anon, authenticated;
revoke all on public.bsu_portal_attendance_records from PUBLIC, anon, authenticated;
revoke all on public.bsu_portal_section_assessments from PUBLIC, anon, authenticated;
revoke all on public.bsu_portal_assessment_scores from PUBLIC, anon, authenticated;
revoke all on public.bsu_portal_class_announcements from PUBLIC, anon, authenticated;
revoke all on public.bsu_portal_admin_audit_log from PUBLIC, anon, authenticated;

grant select, insert, update, delete on public.bsu_portal_staff_permissions to authenticated;
grant select, insert (section_id, student_user_id, class_meeting_id, session_date, status, note),
  update (status, note) on public.bsu_portal_attendance_records to authenticated;
grant select on public.bsu_portal_section_assessments to authenticated;
grant insert (section_id, title, category, max_points, due_at, created_by),
  update (title, category, max_points, due_at) on public.bsu_portal_section_assessments to authenticated;
grant select on public.bsu_portal_assessment_scores to authenticated;
grant insert (assessment_id, enrollment_course_id, earned_points),
  update (earned_points) on public.bsu_portal_assessment_scores to authenticated;
grant select, insert (section_id, title, body, status, created_by, published_at),
  update (title, body, status, published_at) on public.bsu_portal_class_announcements to authenticated;
grant select on public.bsu_portal_admin_audit_log to authenticated;

grant all on public.bsu_portal_staff_permissions to service_role;
grant all on public.bsu_portal_attendance_records to service_role;
grant all on public.bsu_portal_section_assessments to service_role;
grant all on public.bsu_portal_assessment_scores to service_role;
grant all on public.bsu_portal_class_announcements to service_role;
grant all on public.bsu_portal_admin_audit_log to service_role;

drop policy if exists "BSU portal users read own staff permissions" on public.bsu_portal_staff_permissions;
create policy "BSU portal users read own staff permissions"
  on public.bsu_portal_staff_permissions for select to authenticated
  using (user_id = (select auth.uid()) and public.bsu_portal_is_active_user());
drop policy if exists "BSU portal admins manage staff permissions" on public.bsu_portal_staff_permissions;
create policy "BSU portal admins manage staff permissions"
  on public.bsu_portal_staff_permissions for all to authenticated
  using (public.bsu_portal_is_admin())
  with check (
    public.bsu_portal_is_admin()
    and exists (
      select 1 from public.bsu_portal_profiles p
      where p.id = user_id and p.role = 'faculty_staff' and p.status = 'active'
    )
  );

drop policy if exists "BSU portal teachers read assigned student profiles" on public.bsu_portal_profiles;
create policy "BSU portal teachers read assigned student profiles"
  on public.bsu_portal_profiles for select to authenticated
  using (role = 'student' and public.bsu_portal_is_teacher_for_student(id));
drop policy if exists "BSU portal staff read permitted profiles" on public.bsu_portal_profiles;
create policy "BSU portal staff read permitted profiles"
  on public.bsu_portal_profiles for select to authenticated
  using (
    (role = 'student' and (
      public.bsu_portal_staff_can_access_student('students.read', id)
      or public.bsu_portal_staff_can_access_student('enrollment.review', id)
      or public.bsu_portal_staff_can_access_student('academic_records.read', id)
      or public.bsu_portal_staff_can_access_student('documents.process', id)
      or public.bsu_portal_staff_can_access_student('finance.read', id)
    ))
    or (
      role in ('teacher', 'faculty_staff')
      and public.bsu_portal_has_staff_permission('faculty_directory.read')
    )
  );

drop policy if exists "BSU portal teachers read assigned student records" on public.bsu_portal_student_records;
create policy "BSU portal teachers read assigned student records"
  on public.bsu_portal_student_records for select to authenticated
  using (public.bsu_portal_is_teacher_for_student(user_id));
drop policy if exists "BSU portal staff read permitted student records" on public.bsu_portal_student_records;
create policy "BSU portal staff read permitted student records"
  on public.bsu_portal_student_records for select to authenticated
  using (public.bsu_portal_staff_can_access_student('students.read', user_id));

drop policy if exists "BSU portal staff read faculty directory assignments" on public.bsu_portal_course_sections;
create policy "BSU portal staff read faculty directory assignments"
  on public.bsu_portal_course_sections for select to authenticated
  using (public.bsu_portal_has_staff_permission('faculty_directory.read'));

drop policy if exists "BSU portal teachers read assigned enrollments" on public.bsu_portal_enrollments;
create policy "BSU portal teachers read assigned enrollments"
  on public.bsu_portal_enrollments for select to authenticated
  using (public.bsu_portal_is_teacher_for_enrollment(id));
drop policy if exists "BSU portal staff read authorized enrollments" on public.bsu_portal_enrollments;
create policy "BSU portal staff read authorized enrollments"
  on public.bsu_portal_enrollments for select to authenticated
  using (
    public.bsu_portal_staff_can_access_student('enrollment.review', student_user_id)
    or public.bsu_portal_staff_can_access_student('academic_records.read', student_user_id)
  );
drop policy if exists "BSU portal staff review authorized enrollments" on public.bsu_portal_enrollments;
create policy "BSU portal staff review authorized enrollments"
  on public.bsu_portal_enrollments for update to authenticated
  using (
    status = 'pending'
    and public.bsu_portal_staff_can_access_student('enrollment.review', student_user_id)
  )
  with check (
    status in ('enrolled', 'rejected')
    and reviewed_by = (select auth.uid())
    and reviewed_at is not null
    and public.bsu_portal_staff_can_access_student('enrollment.review', student_user_id)
  );
revoke update on public.bsu_portal_enrollments from authenticated;
grant update (status, reviewed_by, reviewed_at) on public.bsu_portal_enrollments to authenticated;

drop policy if exists "BSU portal teachers read assigned enrollment courses" on public.bsu_portal_enrollment_courses;
create policy "BSU portal teachers read assigned enrollment courses"
  on public.bsu_portal_enrollment_courses for select to authenticated
  using (
    public.bsu_portal_is_assigned_teacher(section_id)
    and public.bsu_portal_is_teacher_for_enrollment(enrollment_id)
  );
drop policy if exists "BSU portal staff read permitted enrollment courses" on public.bsu_portal_enrollment_courses;
create policy "BSU portal staff read permitted enrollment courses"
  on public.bsu_portal_enrollment_courses for select to authenticated
  using (
    exists (
      select 1 from public.bsu_portal_enrollments e
      where e.id = enrollment_id
        and (
          public.bsu_portal_staff_can_access_student('academic_records.read', e.student_user_id)
          or public.bsu_portal_staff_can_access_student('enrollment.review', e.student_user_id)
        )
    )
  );

drop policy if exists "BSU portal teachers read assigned grades" on public.bsu_portal_grade_records;
create policy "BSU portal teachers read assigned grades"
  on public.bsu_portal_grade_records for select to authenticated
  using (public.bsu_portal_is_teacher_for_enrollment_course(enrollment_course_id));
drop policy if exists "BSU portal staff read permitted grades" on public.bsu_portal_grade_records;
create policy "BSU portal staff read permitted grades"
  on public.bsu_portal_grade_records for select to authenticated
  using (
    exists (
      select 1
      from public.bsu_portal_enrollment_courses ec
      join public.bsu_portal_enrollments e on e.id = ec.enrollment_id
      where ec.id = enrollment_course_id
        and public.bsu_portal_staff_can_access_student('academic_records.read', e.student_user_id)
    )
  );

drop policy if exists "BSU portal staff read permitted student requirements" on public.bsu_portal_student_requirements;
create policy "BSU portal staff read permitted student requirements"
  on public.bsu_portal_student_requirements for select to authenticated
  using (
    public.bsu_portal_staff_can_access_student('enrollment.review', student_user_id)
    or public.bsu_portal_staff_can_access_student('academic_records.read', student_user_id)
  );

drop policy if exists "BSU portal teachers read assigned attendance" on public.bsu_portal_attendance_records;
create policy "BSU portal teachers read assigned attendance"
  on public.bsu_portal_attendance_records for select to authenticated
  using (public.bsu_portal_is_assigned_teacher(section_id));
drop policy if exists "BSU portal teachers mark assigned attendance" on public.bsu_portal_attendance_records;
create policy "BSU portal teachers mark assigned attendance"
  on public.bsu_portal_attendance_records for insert to authenticated
  with check (
    public.bsu_portal_is_assigned_teacher(section_id)
    and marked_by = (select auth.uid())
  );
drop policy if exists "BSU portal teachers correct assigned attendance" on public.bsu_portal_attendance_records;
create policy "BSU portal teachers correct assigned attendance"
  on public.bsu_portal_attendance_records for update to authenticated
  using (public.bsu_portal_is_assigned_teacher(section_id))
  with check (public.bsu_portal_is_assigned_teacher(section_id));
drop policy if exists "BSU portal students read own attendance" on public.bsu_portal_attendance_records;
create policy "BSU portal students read own attendance"
  on public.bsu_portal_attendance_records for select to authenticated
  using (student_user_id = (select auth.uid()) and public.bsu_portal_is_active_user());
drop policy if exists "BSU portal admins manage attendance" on public.bsu_portal_attendance_records;
create policy "BSU portal admins manage attendance"
  on public.bsu_portal_attendance_records for all to authenticated
  using (public.bsu_portal_is_admin())
  with check (public.bsu_portal_is_admin());

drop policy if exists "BSU portal teachers read assigned assessments" on public.bsu_portal_section_assessments;
create policy "BSU portal teachers read assigned assessments"
  on public.bsu_portal_section_assessments for select to authenticated
  using (public.bsu_portal_is_assigned_teacher(section_id));
drop policy if exists "BSU portal teachers manage assigned assessments" on public.bsu_portal_section_assessments;
create policy "BSU portal teachers manage assigned assessments"
  on public.bsu_portal_section_assessments for all to authenticated
  using (
    public.bsu_portal_is_assigned_teacher(section_id)
    and created_by = (select auth.uid())
  )
  with check (
    public.bsu_portal_is_assigned_teacher(section_id)
    and created_by = (select auth.uid())
  );
drop policy if exists "BSU portal students read enrolled assessments" on public.bsu_portal_section_assessments;
create policy "BSU portal students read enrolled assessments"
  on public.bsu_portal_section_assessments for select to authenticated
  using (
    public.bsu_portal_is_active_user()
    and exists (
      select 1
      from public.bsu_portal_enrollment_courses ec
      join public.bsu_portal_enrollments e on e.id = ec.enrollment_id
      where ec.section_id = bsu_portal_section_assessments.section_id
        and e.student_user_id = (select auth.uid())
        and e.status = 'enrolled'
        and ec.status = 'registered'
    )
  );
drop policy if exists "BSU portal admins manage assessments" on public.bsu_portal_section_assessments;
create policy "BSU portal admins manage assessments"
  on public.bsu_portal_section_assessments for all to authenticated
  using (public.bsu_portal_is_admin())
  with check (public.bsu_portal_is_admin());

drop policy if exists "BSU portal teachers read assigned assessment scores" on public.bsu_portal_assessment_scores;
create policy "BSU portal teachers read assigned assessment scores"
  on public.bsu_portal_assessment_scores for select to authenticated
  using (
    exists (
      select 1
      from public.bsu_portal_section_assessments a
      where a.id = assessment_id
        and public.bsu_portal_is_assigned_teacher(a.section_id)
    )
  );
drop policy if exists "BSU portal teachers manage assigned assessment scores" on public.bsu_portal_assessment_scores;
create policy "BSU portal teachers manage assigned assessment scores"
  on public.bsu_portal_assessment_scores for all to authenticated
  using (
    exists (
      select 1
      from public.bsu_portal_section_assessments a
      where a.id = assessment_id
        and public.bsu_portal_is_assigned_teacher(a.section_id)
    )
  )
  with check (
    exists (
      select 1
      from public.bsu_portal_section_assessments a
      where a.id = assessment_id
        and public.bsu_portal_is_assigned_teacher(a.section_id)
    )
  );
drop policy if exists "BSU portal students read own assessment scores" on public.bsu_portal_assessment_scores;
create policy "BSU portal students read own assessment scores"
  on public.bsu_portal_assessment_scores for select to authenticated
  using (
    public.bsu_portal_is_active_user()
    and exists (
      select 1
      from public.bsu_portal_enrollment_courses ec
      join public.bsu_portal_enrollments e on e.id = ec.enrollment_id
      where ec.id = enrollment_course_id
        and e.student_user_id = (select auth.uid())
        and e.status = 'enrolled'
    )
  );
drop policy if exists "BSU portal admins manage assessment scores" on public.bsu_portal_assessment_scores;
create policy "BSU portal admins manage assessment scores"
  on public.bsu_portal_assessment_scores for all to authenticated
  using (public.bsu_portal_is_admin())
  with check (public.bsu_portal_is_admin());

drop policy if exists "BSU portal teachers manage own class announcements" on public.bsu_portal_class_announcements;
create policy "BSU portal teachers manage own class announcements"
  on public.bsu_portal_class_announcements for all to authenticated
  using (
    public.bsu_portal_is_assigned_teacher(section_id)
    and created_by = (select auth.uid())
  )
  with check (
    public.bsu_portal_is_assigned_teacher(section_id)
    and created_by = (select auth.uid())
  );
drop policy if exists "BSU portal students read class announcements" on public.bsu_portal_class_announcements;
create policy "BSU portal students read class announcements"
  on public.bsu_portal_class_announcements for select to authenticated
  using (
    status = 'published'
    and public.bsu_portal_is_active_user()
    and exists (
      select 1
      from public.bsu_portal_enrollment_courses ec
      join public.bsu_portal_enrollments e on e.id = ec.enrollment_id
      where ec.section_id = bsu_portal_class_announcements.section_id
        and e.student_user_id = (select auth.uid())
        and e.status = 'enrolled'
        and ec.status = 'registered'
    )
  );
drop policy if exists "BSU portal admins manage class announcements" on public.bsu_portal_class_announcements;
create policy "BSU portal admins manage class announcements"
  on public.bsu_portal_class_announcements for all to authenticated
  using (public.bsu_portal_is_admin())
  with check (public.bsu_portal_is_admin());

drop policy if exists "BSU portal staff manage assigned announcements" on public.bsu_portal_announcements;
create policy "BSU portal staff manage assigned announcements"
  on public.bsu_portal_announcements for all to authenticated
  using (
    public.bsu_portal_has_staff_permission('announcements.manage', target_college_id)
    and created_by = (select auth.uid())
  )
  with check (
    public.bsu_portal_has_staff_permission('announcements.manage', target_college_id)
    and created_by = (select auth.uid())
  );

drop policy if exists "BSU portal staff manage calendar events" on public.bsu_portal_calendar_events;
create policy "BSU portal staff manage calendar events"
  on public.bsu_portal_calendar_events for all to authenticated
  using (
    public.bsu_portal_has_staff_permission('calendar.manage', target_college_id)
    and created_by = (select auth.uid())
  )
  with check (
    public.bsu_portal_has_staff_permission('calendar.manage', target_college_id)
    and created_by = (select auth.uid())
  );

drop policy if exists "BSU portal staff read authorized document requests" on public.bsu_portal_document_requests;
create policy "BSU portal staff read authorized document requests"
  on public.bsu_portal_document_requests for select to authenticated
  using (public.bsu_portal_staff_can_access_student('documents.process', requester_user_id));
drop policy if exists "BSU portal staff process authorized document requests" on public.bsu_portal_document_requests;
create policy "BSU portal staff process authorized document requests"
  on public.bsu_portal_document_requests for update to authenticated
  using (
    status in ('pending', 'in_review')
    and public.bsu_portal_staff_can_access_student('documents.process', requester_user_id)
  )
  with check (
    status in ('in_review', 'ready', 'rejected')
    and
    public.bsu_portal_staff_can_access_student('documents.process', requester_user_id)
    and processed_by = (select auth.uid())
    and processed_at is not null
  );

drop policy if exists "BSU portal staff read authorized assessments" on public.bsu_portal_assessments;
create policy "BSU portal staff read authorized assessments"
  on public.bsu_portal_assessments for select to authenticated
  using (
    exists (
      select 1 from public.bsu_portal_enrollments e
      where e.id = enrollment_id
        and public.bsu_portal_staff_can_access_student('finance.read', e.student_user_id)
    )
  );
drop policy if exists "BSU portal staff read authorized assessment items" on public.bsu_portal_assessment_items;
create policy "BSU portal staff read authorized assessment items"
  on public.bsu_portal_assessment_items for select to authenticated
  using (
    exists (
      select 1
      from public.bsu_portal_assessments a
      join public.bsu_portal_enrollments e on e.id = a.enrollment_id
      where a.id = assessment_id
        and public.bsu_portal_staff_can_access_student('finance.read', e.student_user_id)
    )
  );
drop policy if exists "BSU portal staff read authorized payments" on public.bsu_portal_payment_transactions;
create policy "BSU portal staff read authorized payments"
  on public.bsu_portal_payment_transactions for select to authenticated
  using (
    exists (
      select 1
      from public.bsu_portal_assessments a
      join public.bsu_portal_enrollments e on e.id = a.enrollment_id
      where a.id = assessment_id
        and public.bsu_portal_staff_can_access_student('finance.read', e.student_user_id)
    )
  );

drop policy if exists "BSU portal users read own admin audit entries" on public.bsu_portal_admin_audit_log;
create policy "BSU portal users read own admin audit entries"
  on public.bsu_portal_admin_audit_log for select to authenticated
  using (
    actor_user_id = (select auth.uid())
    or public.bsu_portal_is_admin()
  );

commit;
