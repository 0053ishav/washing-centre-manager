-- Car size and colour are optional service filters. Empty arrays mean the
-- service applies regardless of those attributes.
alter table public.wash_services
  drop constraint if exists wash_services_car_options_require_car_check;

alter table public.wash_services
  add constraint wash_services_car_options_require_car_check
  check (
    'car' = any(vehicle_categories)
    or (cardinality(car_sizes) = 0 and cardinality(car_colors) = 0)
  );
