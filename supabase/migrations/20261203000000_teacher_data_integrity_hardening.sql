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
     or new.session_date > current_date then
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

create or replace function public.bsu_portal_validate_assessment_max_points()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.bsu_portal_assessment_scores sc
    where sc.assessment_id = new.id
      and sc.earned_points > new.max_points
  ) then
    raise exception 'Assessment maximum cannot be lower than a score already recorded.';
  end if;

  return new;
end;
$$;

revoke all on function public.bsu_portal_validate_assessment_max_points()
  from PUBLIC, anon, authenticated;

drop trigger if exists bsu_portal_assessment_max_points_validate
  on public.bsu_portal_section_assessments;
create trigger bsu_portal_assessment_max_points_validate
before update of max_points on public.bsu_portal_section_assessments
for each row execute function public.bsu_portal_validate_assessment_max_points();

commit;
