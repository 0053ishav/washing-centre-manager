-- Store car-specific details on vehicles without making registration mandatory.
alter table public.vehicles
  add column vehicle_category text,
  add column car_size text,
  add column car_color text;

alter table public.vehicles
  add constraint vehicles_vehicle_category_check
    check (vehicle_category is null or vehicle_category in ('car', 'bike', 'other')),
  add constraint vehicles_car_size_check
    check (car_size is null or car_size in ('small', 'big')),
  add constraint vehicles_car_color_check
    check (car_color is null or car_color in ('white', 'black', 'other')),
  add constraint vehicles_car_attributes_only_for_cars_check
    check (
      vehicle_category = 'car'
      or (car_size is null and car_color is null)
    );
