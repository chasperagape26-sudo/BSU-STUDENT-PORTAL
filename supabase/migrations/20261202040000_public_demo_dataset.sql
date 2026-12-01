begin;

create table if not exists public.bsu_portal_demo_datasets (
  dataset_key text primary key
    check (dataset_key = 'student-portal'),
  payload jsonb not null
    check (jsonb_typeof(payload) = 'object'),
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.bsu_portal_demo_datasets enable row level security;

revoke all on public.bsu_portal_demo_datasets from PUBLIC, anon, authenticated;
grant select on public.bsu_portal_demo_datasets to anon, authenticated;
grant all on public.bsu_portal_demo_datasets to service_role;

drop policy if exists "Public can read the active student demo dataset"
  on public.bsu_portal_demo_datasets;
create policy "Public can read the active student demo dataset"
  on public.bsu_portal_demo_datasets for select to anon, authenticated
  using (dataset_key = 'student-portal' and is_active);

commit;
