-- Workspace-scoped icon choices for service and vehicle categories.
alter table public.wash_services
  add column icon_key text not null default 'sparkles';

create table public.workspace_vehicle_categories (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  category_key text not null,
  icon_key text not null default 'car-front',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workspace_vehicle_categories_key_length
    check (char_length(btrim(category_key)) between 1 and 60),
  constraint workspace_vehicle_categories_icon_key_length
    check (char_length(btrim(icon_key)) between 1 and 60),
  constraint workspace_vehicle_categories_workspace_key_unique
    unique (workspace_id, category_key)
);

create index workspace_vehicle_categories_workspace_idx
  on public.workspace_vehicle_categories (workspace_id);

create trigger workspace_vehicle_categories_set_updated_at
  before update on public.workspace_vehicle_categories
  for each row execute function private.set_updated_at();

create trigger workspace_vehicle_categories_prevent_workspace_change
  before update on public.workspace_vehicle_categories
  for each row execute function private.prevent_workspace_change();

alter table public.workspace_vehicle_categories enable row level security;

grant select, insert, update on public.workspace_vehicle_categories to authenticated;

create policy workspace_vehicle_categories_select_member
  on public.workspace_vehicle_categories for select to authenticated
  using (private.is_workspace_member(workspace_id));

create policy workspace_vehicle_categories_insert_owner
  on public.workspace_vehicle_categories for insert to authenticated
  with check (private.has_workspace_role(workspace_id, array['owner']::text[]));

create policy workspace_vehicle_categories_update_owner
  on public.workspace_vehicle_categories for update to authenticated
  using (private.has_workspace_role(workspace_id, array['owner']::text[]))
  with check (private.has_workspace_role(workspace_id, array['owner']::text[]));
