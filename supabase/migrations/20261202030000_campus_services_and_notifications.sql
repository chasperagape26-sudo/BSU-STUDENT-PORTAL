begin;

create table if not exists public.bsu_portal_announcements (
  id uuid primary key default gen_random_uuid(),
  category text not null check (length(btrim(category)) between 1 and 80),
  title text not null check (length(btrim(title)) between 1 and 240),
  summary text not null check (length(btrim(summary)) between 1 and 1000),
  body text,
  action_url text check (action_url is null or action_url ~ '^https://'),
  status text not null default 'draft'
    check (status in ('draft', 'scheduled', 'published', 'archived')),
  target_role text check (target_role is null or target_role in ('student', 'teacher', 'faculty_staff', 'admin')),
  target_college_id uuid references public.bsu_portal_colleges (id) on delete set null,
  target_program_id uuid references public.bsu_portal_programs (id) on delete set null,
  published_at timestamptz,
  expires_at timestamptz,
  created_by uuid references public.bsu_portal_profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (expires_at is null or published_at is null or expires_at > published_at)
);

create table if not exists public.bsu_portal_calendar_events (
  id uuid primary key default gen_random_uuid(),
  category text not null check (length(btrim(category)) between 1 and 80),
  title text not null check (length(btrim(title)) between 1 and 240),
  description text,
  location text check (location is null or length(location) <= 240),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  status text not null default 'draft'
    check (status in ('draft', 'scheduled', 'published', 'cancelled')),
  target_role text check (target_role is null or target_role in ('student', 'teacher', 'faculty_staff', 'admin')),
  target_college_id uuid references public.bsu_portal_colleges (id) on delete set null,
  target_program_id uuid references public.bsu_portal_programs (id) on delete set null,
  created_by uuid references public.bsu_portal_profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create table if not exists public.bsu_portal_services (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(btrim(name)) between 1 and 160),
  description text not null check (length(btrim(description)) between 1 and 2000),
  contact text check (contact is null or length(contact) <= 240),
  action_label text check (action_label is null or length(action_label) <= 100),
  action_url text check (action_url is null or action_url ~ '^https://'),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bsu_portal_document_types (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (length(btrim(code)) between 2 and 40),
  name text not null check (length(btrim(name)) between 1 and 160),
  description text,
  estimated_processing_days smallint check (estimated_processing_days is null or estimated_processing_days between 0 and 365),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.bsu_portal_document_requests (
  id uuid primary key default gen_random_uuid(),
  requester_user_id uuid not null references public.bsu_portal_profiles (id) on delete restrict,
  document_type_id uuid not null references public.bsu_portal_document_types (id) on delete restrict,
  reference_code text not null unique
    default ('BSU-DR-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))),
  status text not null default 'pending'
    check (status in ('pending', 'in_review', 'ready', 'rejected', 'cancelled')),
  student_note text check (student_note is null or length(student_note) <= 1000),
  processing_note text check (processing_note is null or length(processing_note) <= 1000),
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  processed_by uuid references public.bsu_portal_profiles (id) on delete set null,
  processed_at timestamptz
);

create table if not exists public.bsu_portal_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_user_id uuid not null references public.bsu_portal_profiles (id) on delete cascade,
  category text not null check (length(btrim(category)) between 1 and 80),
  title text not null check (length(btrim(title)) between 1 and 240),
  detail text not null check (length(btrim(detail)) between 1 and 2000),
  action_path text check (action_path is null or (action_path ~ '^/' and action_path !~ '^//')),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.bsu_portal_notification_preferences (
  user_id uuid not null references public.bsu_portal_profiles (id) on delete cascade,
  preference_key text not null
    check (preference_key in ('email-notices', 'academic-reminders', 'payment-notices')),
  enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (user_id, preference_key)
);

create table if not exists public.bsu_portal_activity_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.bsu_portal_profiles (id) on delete cascade,
  event_type text not null check (length(btrim(event_type)) between 1 and 80),
  title text not null check (length(btrim(title)) between 1 and 240),
  detail text check (detail is null or length(detail) <= 1000),
  occurred_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb
    check (jsonb_typeof(metadata) = 'object')
);

create index if not exists bsu_portal_announcements_publication_idx
  on public.bsu_portal_announcements (status, published_at desc, expires_at);
create index if not exists bsu_portal_events_publication_idx
  on public.bsu_portal_calendar_events (status, starts_at);
create index if not exists bsu_portal_services_active_order_idx
  on public.bsu_portal_services (is_active, sort_order, name);
create index if not exists bsu_portal_document_requests_owner_idx
  on public.bsu_portal_document_requests (requester_user_id, submitted_at desc);
create index if not exists bsu_portal_notifications_owner_unread_idx
  on public.bsu_portal_notifications (recipient_user_id, read_at, created_at desc);
create index if not exists bsu_portal_activity_owner_date_idx
  on public.bsu_portal_activity_events (user_id, occurred_at desc);

create or replace function public.bsu_portal_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.bsu_portal_touch_updated_at() from PUBLIC, anon, authenticated;

drop trigger if exists bsu_portal_announcement_updated_at on public.bsu_portal_announcements;
create trigger bsu_portal_announcement_updated_at
before update on public.bsu_portal_announcements
for each row execute function public.bsu_portal_touch_updated_at();

drop trigger if exists bsu_portal_calendar_event_updated_at on public.bsu_portal_calendar_events;
create trigger bsu_portal_calendar_event_updated_at
before update on public.bsu_portal_calendar_events
for each row execute function public.bsu_portal_touch_updated_at();

drop trigger if exists bsu_portal_service_updated_at on public.bsu_portal_services;
create trigger bsu_portal_service_updated_at
before update on public.bsu_portal_services
for each row execute function public.bsu_portal_touch_updated_at();

drop trigger if exists bsu_portal_document_request_updated_at on public.bsu_portal_document_requests;
create trigger bsu_portal_document_request_updated_at
before update on public.bsu_portal_document_requests
for each row execute function public.bsu_portal_touch_updated_at();

drop trigger if exists bsu_portal_notification_preference_updated_at on public.bsu_portal_notification_preferences;
create trigger bsu_portal_notification_preference_updated_at
before update on public.bsu_portal_notification_preferences
for each row execute function public.bsu_portal_touch_updated_at();

alter table public.bsu_portal_announcements enable row level security;
alter table public.bsu_portal_calendar_events enable row level security;
alter table public.bsu_portal_services enable row level security;
alter table public.bsu_portal_document_types enable row level security;
alter table public.bsu_portal_document_requests enable row level security;
alter table public.bsu_portal_notifications enable row level security;
alter table public.bsu_portal_notification_preferences enable row level security;
alter table public.bsu_portal_activity_events enable row level security;

revoke all on public.bsu_portal_announcements from PUBLIC, anon, authenticated;
revoke all on public.bsu_portal_calendar_events from PUBLIC, anon, authenticated;
revoke all on public.bsu_portal_services from PUBLIC, anon, authenticated;
revoke all on public.bsu_portal_document_types from PUBLIC, anon, authenticated;
revoke all on public.bsu_portal_document_requests from PUBLIC, anon, authenticated;
revoke all on public.bsu_portal_notifications from PUBLIC, anon, authenticated;
revoke all on public.bsu_portal_notification_preferences from PUBLIC, anon, authenticated;
revoke all on public.bsu_portal_activity_events from PUBLIC, anon, authenticated;

grant select, insert, update, delete on public.bsu_portal_announcements to authenticated;
grant select, insert, update, delete on public.bsu_portal_calendar_events to authenticated;
grant select, insert, update, delete on public.bsu_portal_services to authenticated;
grant select, insert, update, delete on public.bsu_portal_document_types to authenticated;
grant select on public.bsu_portal_document_requests to authenticated;
grant insert (requester_user_id, document_type_id, student_note)
  on public.bsu_portal_document_requests to authenticated;
grant update (status, processing_note, processed_by, processed_at)
  on public.bsu_portal_document_requests to authenticated;
grant delete on public.bsu_portal_document_requests to authenticated;
grant select on public.bsu_portal_notifications to authenticated;
grant update (read_at) on public.bsu_portal_notifications to authenticated;
grant select, delete on public.bsu_portal_notification_preferences to authenticated;
grant insert (user_id, preference_key, enabled)
  on public.bsu_portal_notification_preferences to authenticated;
grant update (enabled) on public.bsu_portal_notification_preferences to authenticated;
grant select on public.bsu_portal_activity_events to authenticated;

grant all on public.bsu_portal_announcements to service_role;
grant all on public.bsu_portal_calendar_events to service_role;
grant all on public.bsu_portal_services to service_role;
grant all on public.bsu_portal_document_types to service_role;
grant all on public.bsu_portal_document_requests to service_role;
grant all on public.bsu_portal_notifications to service_role;
grant all on public.bsu_portal_notification_preferences to service_role;
grant all on public.bsu_portal_activity_events to service_role;

drop policy if exists "BSU portal users read published announcements" on public.bsu_portal_announcements;
create policy "BSU portal users read published announcements"
  on public.bsu_portal_announcements for select to authenticated
  using (
    (
      public.bsu_portal_is_admin()
      or (
        public.bsu_portal_is_active_user()
        and status in ('scheduled', 'published')
        and (published_at is null or published_at <= now())
        and (expires_at is null or expires_at > now())
        and (
          target_role is null
          or target_role = (
            select p.role from public.bsu_portal_profiles p where p.id = (select auth.uid())
          )
        )
        and (
          target_college_id is null
          or exists (
            select 1 from public.bsu_portal_student_records sr
            where sr.user_id = (select auth.uid())
              and sr.college_id = target_college_id
          )
        )
        and (
          target_program_id is null
          or exists (
            select 1 from public.bsu_portal_student_records sr
            where sr.user_id = (select auth.uid())
              and sr.program_id = target_program_id
          )
        )
      )
    )
  );

drop policy if exists "BSU portal admins manage announcements" on public.bsu_portal_announcements;
create policy "BSU portal admins manage announcements"
  on public.bsu_portal_announcements for all to authenticated
  using (public.bsu_portal_is_admin())
  with check (public.bsu_portal_is_admin());

drop policy if exists "BSU portal users read published calendar events" on public.bsu_portal_calendar_events;
create policy "BSU portal users read published calendar events"
  on public.bsu_portal_calendar_events for select to authenticated
  using (
    public.bsu_portal_is_admin()
    or (
      public.bsu_portal_is_active_user()
      and status in ('scheduled', 'published')
      and (
        target_role is null
        or target_role = (
          select p.role from public.bsu_portal_profiles p where p.id = (select auth.uid())
        )
      )
      and (
        target_college_id is null
        or exists (
          select 1 from public.bsu_portal_student_records sr
          where sr.user_id = (select auth.uid())
            and sr.college_id = target_college_id
        )
      )
      and (
        target_program_id is null
        or exists (
          select 1 from public.bsu_portal_student_records sr
          where sr.user_id = (select auth.uid())
            and sr.program_id = target_program_id
        )
      )
    )
  );

drop policy if exists "BSU portal admins manage calendar events" on public.bsu_portal_calendar_events;
create policy "BSU portal admins manage calendar events"
  on public.bsu_portal_calendar_events for all to authenticated
  using (public.bsu_portal_is_admin())
  with check (public.bsu_portal_is_admin());

drop policy if exists "BSU portal users read active services" on public.bsu_portal_services;
create policy "BSU portal users read active services"
  on public.bsu_portal_services for select to authenticated
  using (public.bsu_portal_is_active_user() and (is_active or public.bsu_portal_is_admin()));

drop policy if exists "BSU portal admins manage services" on public.bsu_portal_services;
create policy "BSU portal admins manage services"
  on public.bsu_portal_services for all to authenticated
  using (public.bsu_portal_is_admin())
  with check (public.bsu_portal_is_admin());

drop policy if exists "BSU portal users read active document types" on public.bsu_portal_document_types;
create policy "BSU portal users read active document types"
  on public.bsu_portal_document_types for select to authenticated
  using (public.bsu_portal_is_active_user() and (is_active or public.bsu_portal_is_admin()));

drop policy if exists "BSU portal admins manage document types" on public.bsu_portal_document_types;
create policy "BSU portal admins manage document types"
  on public.bsu_portal_document_types for all to authenticated
  using (public.bsu_portal_is_admin())
  with check (public.bsu_portal_is_admin());

drop policy if exists "BSU portal users read own document requests" on public.bsu_portal_document_requests;
create policy "BSU portal users read own document requests"
  on public.bsu_portal_document_requests for select to authenticated
  using (
    public.bsu_portal_is_active_user()
    and (requester_user_id = (select auth.uid()) or public.bsu_portal_is_admin())
  );

drop policy if exists "BSU portal users create own document requests" on public.bsu_portal_document_requests;
create policy "BSU portal users create own document requests"
  on public.bsu_portal_document_requests for insert to authenticated
  with check (
    public.bsu_portal_is_active_user()
    and
    requester_user_id = (select auth.uid())
    and exists (
      select 1 from public.bsu_portal_document_types dt
      where dt.id = document_type_id and dt.is_active
    )
  );

drop policy if exists "BSU portal admins manage document requests" on public.bsu_portal_document_requests;
create policy "BSU portal admins manage document requests"
  on public.bsu_portal_document_requests for all to authenticated
  using (public.bsu_portal_is_admin())
  with check (public.bsu_portal_is_admin());

drop policy if exists "BSU portal users read own notifications" on public.bsu_portal_notifications;
create policy "BSU portal users read own notifications"
  on public.bsu_portal_notifications for select to authenticated
  using (public.bsu_portal_is_active_user() and recipient_user_id = (select auth.uid()));

drop policy if exists "BSU portal users mark own notifications read" on public.bsu_portal_notifications;
create policy "BSU portal users mark own notifications read"
  on public.bsu_portal_notifications for update to authenticated
  using (public.bsu_portal_is_active_user() and recipient_user_id = (select auth.uid()))
  with check (public.bsu_portal_is_active_user() and recipient_user_id = (select auth.uid()));

drop policy if exists "BSU portal users manage own notification preferences" on public.bsu_portal_notification_preferences;
create policy "BSU portal users manage own notification preferences"
  on public.bsu_portal_notification_preferences for all to authenticated
  using (public.bsu_portal_is_active_user() and user_id = (select auth.uid()))
  with check (public.bsu_portal_is_active_user() and user_id = (select auth.uid()));

drop policy if exists "BSU portal users read own activity" on public.bsu_portal_activity_events;
create policy "BSU portal users read own activity"
  on public.bsu_portal_activity_events for select to authenticated
  using (public.bsu_portal_is_active_user() and user_id = (select auth.uid()));

commit;
