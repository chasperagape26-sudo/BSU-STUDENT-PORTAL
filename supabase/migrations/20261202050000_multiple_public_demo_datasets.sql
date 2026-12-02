begin;

alter table public.bsu_portal_demo_datasets
  drop constraint if exists bsu_portal_demo_datasets_dataset_key_check;

alter table public.bsu_portal_demo_datasets
  add constraint bsu_portal_demo_datasets_dataset_key_check
  check (dataset_key in ('student-portal', 'student-portal-demo-2026-002'));

drop policy if exists "Public can read the active student demo dataset"
  on public.bsu_portal_demo_datasets;
create policy "Public can read the active student demo dataset"
  on public.bsu_portal_demo_datasets for select to anon, authenticated
  using (dataset_key in ('student-portal', 'student-portal-demo-2026-002') and is_active);

commit;
