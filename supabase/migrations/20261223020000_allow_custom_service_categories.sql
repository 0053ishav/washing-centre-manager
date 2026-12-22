-- Custom vehicle categories are stored in vehicle_category for legacy compatibility
-- and in vehicle_categories as the authoritative multi-select field.
-- The old constraint only allowed car, bike, and other, blocking custom categories.
alter table public.wash_services
  drop constraint if exists wash_services_category_check;
