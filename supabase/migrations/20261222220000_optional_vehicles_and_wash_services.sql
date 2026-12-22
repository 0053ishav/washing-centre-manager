-- Make vehicle details optional and add workspace-managed wash services.
-- Existing wash records keep their service_name/price snapshots unchanged.

alter table public.vehicles
  alter column registration_number drop not null;

alter table public.wash_records
  alter column vehicle_id drop not null,
  add column vehicle_category text,
  add column wash_service_id uuid;

alter table public.wash_records
  add constraint wash_records_vehicle_category_check
    check (vehicle_category is null or vehicle_category in ('car', 'bike', 'other'));

create table public.wash_services (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  vehicle_category text not null,
  description text,
  price numeric(12,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  constraint wash_services_name_length check (char_length(btrim(name)) between 1 and 120),
  constraint wash_services_category_check check (vehicle_category in ('car', 'bike', 'other')),
  constraint wash_services_description_length check (description is null or char_length(btrim(description)) <= 500),
  constraint wash_services_price_nonnegative check (price >= 0),
  constraint wash_services_workspace_id_id_key unique (workspace_id, id)
);

create unique index wash_services_workspace_active_name_uidx
  on public.wash_services (workspace_id, lower(btrim(name)))
  where archived_at is null;
create index wash_services_workspace_category_idx
  on public.wash_services (workspace_id, vehicle_category, lower(name))
  where archived_at is null;

alter table public.wash_records
  add constraint wash_records_service_same_workspace_fk
    foreign key (workspace_id, wash_service_id)
    references public.wash_services (workspace_id, id) on delete restrict;

create index wash_records_workspace_service_created_idx
  on public.wash_records (workspace_id, wash_service_id, created_at desc)
  where wash_service_id is not null;

create trigger wash_services_set_updated_at
  before update on public.wash_services
  for each row execute function private.set_updated_at();

create trigger wash_services_prevent_workspace_change
  before update on public.wash_services
  for each row execute function private.prevent_workspace_change();

alter table public.wash_services enable row level security;

grant select, insert, update on public.wash_services to authenticated;

create policy wash_services_select_member on public.wash_services
  for select to authenticated
  using (private.is_workspace_member(workspace_id));

create policy wash_services_insert_owner on public.wash_services
  for insert to authenticated
  with check (private.has_workspace_role(workspace_id, array['owner']::text[]));

create policy wash_services_update_owner on public.wash_services
  for update to authenticated
  using (private.has_workspace_role(workspace_id, array['owner']::text[]))
  with check (private.has_workspace_role(workspace_id, array['owner']::text[]));

-- Service name and price on wash_records remain immutable snapshots of the
-- selected service at the time of the wash; later catalogue edits do not
-- rewrite historical records.
