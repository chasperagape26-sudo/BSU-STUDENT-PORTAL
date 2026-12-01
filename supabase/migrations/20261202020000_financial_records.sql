begin;

create table if not exists public.bsu_portal_assessments (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null unique references public.bsu_portal_enrollments (id) on delete restrict,
  due_at timestamptz,
  status text not null default 'open'
    check (status in ('open', 'partially_paid', 'paid', 'cancelled', 'waived')),
  student_note text check (student_note is null or length(student_note) <= 1000),
  created_by uuid references public.bsu_portal_profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.bsu_portal_assessment_items (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.bsu_portal_assessments (id) on delete cascade,
  category text not null check (length(btrim(category)) between 1 and 80),
  description text not null check (length(btrim(description)) between 1 and 240),
  amount numeric(12, 2) not null check (amount >= 0),
  created_at timestamptz not null default now()
);

create table if not exists public.bsu_portal_payment_transactions (
  id uuid primary key default gen_random_uuid(),
  assessment_id uuid not null references public.bsu_portal_assessments (id) on delete restrict,
  reference_code text not null unique
    default ('BSU-PAY-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))),
  provider_reference text unique,
  payment_method text not null
    check (payment_method in ('cash', 'bank_transfer', 'online', 'scholarship', 'adjustment', 'other')),
  amount numeric(12, 2) not null check (amount > 0),
  status text not null default 'pending'
    check (status in ('pending', 'posted', 'failed', 'refunded', 'voided')),
  paid_at timestamptz,
  recorded_by uuid references public.bsu_portal_profiles (id) on delete set null,
  student_note text check (student_note is null or length(student_note) <= 1000),
  created_at timestamptz not null default now(),
  check (status <> 'posted' or paid_at is not null)
);

create index if not exists bsu_portal_assessments_enrollment_idx
  on public.bsu_portal_assessments (enrollment_id, status);
create index if not exists bsu_portal_assessment_items_assessment_idx
  on public.bsu_portal_assessment_items (assessment_id);
create index if not exists bsu_portal_payments_assessment_date_idx
  on public.bsu_portal_payment_transactions (assessment_id, created_at desc);
create index if not exists bsu_portal_payments_status_idx
  on public.bsu_portal_payment_transactions (status, created_at desc);

create or replace function public.bsu_portal_touch_assessment()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.bsu_portal_touch_assessment() from PUBLIC, anon, authenticated;

drop trigger if exists bsu_portal_assessment_updated_at on public.bsu_portal_assessments;
create trigger bsu_portal_assessment_updated_at
before update on public.bsu_portal_assessments
for each row execute function public.bsu_portal_touch_assessment();

alter table public.bsu_portal_assessments enable row level security;
alter table public.bsu_portal_assessment_items enable row level security;
alter table public.bsu_portal_payment_transactions enable row level security;

revoke all on public.bsu_portal_assessments from PUBLIC, anon, authenticated;
revoke all on public.bsu_portal_assessment_items from PUBLIC, anon, authenticated;
revoke all on public.bsu_portal_payment_transactions from PUBLIC, anon, authenticated;

grant select, insert, update, delete on public.bsu_portal_assessments to authenticated;
grant select, insert, update, delete on public.bsu_portal_assessment_items to authenticated;
grant select, insert, update, delete on public.bsu_portal_payment_transactions to authenticated;
grant all on public.bsu_portal_assessments to service_role;
grant all on public.bsu_portal_assessment_items to service_role;
grant all on public.bsu_portal_payment_transactions to service_role;

drop policy if exists "BSU portal students read own assessments" on public.bsu_portal_assessments;
create policy "BSU portal students read own assessments"
  on public.bsu_portal_assessments for select to authenticated
  using (
    public.bsu_portal_is_active_user()
    and exists (
      select 1
      from public.bsu_portal_enrollments e
      where e.id = enrollment_id
        and e.student_user_id = (select auth.uid())
    )
  );

drop policy if exists "BSU portal admins manage assessments" on public.bsu_portal_assessments;
create policy "BSU portal admins manage assessments"
  on public.bsu_portal_assessments for all to authenticated
  using (public.bsu_portal_is_admin())
  with check (public.bsu_portal_is_admin());

drop policy if exists "BSU portal students read own assessment items" on public.bsu_portal_assessment_items;
create policy "BSU portal students read own assessment items"
  on public.bsu_portal_assessment_items for select to authenticated
  using (
    public.bsu_portal_is_active_user()
    and exists (
      select 1
      from public.bsu_portal_assessments a
      join public.bsu_portal_enrollments e on e.id = a.enrollment_id
      where a.id = assessment_id
        and e.student_user_id = (select auth.uid())
    )
  );

drop policy if exists "BSU portal admins manage assessment items" on public.bsu_portal_assessment_items;
create policy "BSU portal admins manage assessment items"
  on public.bsu_portal_assessment_items for all to authenticated
  using (public.bsu_portal_is_admin())
  with check (public.bsu_portal_is_admin());

drop policy if exists "BSU portal students read own payment transactions" on public.bsu_portal_payment_transactions;
create policy "BSU portal students read own payment transactions"
  on public.bsu_portal_payment_transactions for select to authenticated
  using (
    public.bsu_portal_is_active_user()
    and exists (
      select 1
      from public.bsu_portal_assessments a
      join public.bsu_portal_enrollments e on e.id = a.enrollment_id
      where a.id = assessment_id
        and e.student_user_id = (select auth.uid())
    )
  );

drop policy if exists "BSU portal admins manage payment transactions" on public.bsu_portal_payment_transactions;
create policy "BSU portal admins manage payment transactions"
  on public.bsu_portal_payment_transactions for all to authenticated
  using (public.bsu_portal_is_admin())
  with check (public.bsu_portal_is_admin());

commit;
