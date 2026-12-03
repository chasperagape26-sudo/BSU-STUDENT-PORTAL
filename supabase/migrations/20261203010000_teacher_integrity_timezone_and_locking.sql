begin;

create or replace function public.bsu_portal_validate_attendance()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  meeting_weekday smallint;
  term_starts_on date;
  term_ends_on date;
  university_date date := (now() at time zone 'Asia/Manila')::date;
begin
  select cm.weekday, t.starts_on, t.ends_on
    into meeting_weekday, term_starts_on, term_ends_on
  from public.bsu_portal_class_meetings cm
  join public.bsu_portal_course_sections s on s.id = cm.section_id
  join public.bsu_portal_academic_terms t on t.id = s.term_id
  where cm.id = new.class_meeting_id
    and cm.section_id = new.section_id;

  if not found then
    raise exception 'Attendance meeting must belong to the selected class section.';
  end if;

  if extract(isodow from new.session_date)::smallint <> meeting_weekday then
    raise exception 'Attendance date must match the scheduled weekday.';
  end if;

  if new.session_date < term_starts_on
     or new.session_date > term_ends_on
     or new.session_date > university_date then
    raise exception 'Attendance date must be within the class term and cannot be in the future.';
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
  where a.id = new.assessment_id
  for share;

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

commit;
