-- A service is a single catalogue record. It can apply to several vehicle
-- categories, car sizes and car colours while retaining one configured price.
-- Keep legacy scalar columns temporarily for compatibility with older clients.
alter table public.wash_services
  add column vehicle_categories text[] not null default '{}',
  add column car_sizes text[] not null default '{}',
  add column car_colors text[] not null default '{}';

update public.wash_services
   set vehicle_categories = array[lower(btrim(vehicle_category))],
       car_sizes = case when car_size is null then '{}'::text[] else array[car_size] end,
       car_colors = case when car_color is null then '{}'::text[] else array[car_color] end;

alter table public.wash_services
  drop constraint if exists wash_services_car_size_check,
  drop constraint if exists wash_services_car_color_check,
  drop constraint if exists wash_services_car_attributes_only_for_cars_check,
  drop constraint if exists wash_services_car_attributes_pair_check;

drop index if exists public.wash_services_workspace_active_variant_uidx;
drop index if exists public.wash_services_workspace_active_name_uidx;

alter table public.wash_services
  add constraint wash_services_vehicle_categories_nonempty_check
    check (cardinality(vehicle_categories) > 0),
  add constraint wash_services_car_sizes_allowed_check
    check (car_sizes <@ array['small', 'big']::text[]),
  add constraint wash_services_car_colors_allowed_check
    check (car_colors <@ array['white', 'black', 'other']::text[]),
  add constraint wash_services_car_options_require_car_check
    check (
      'car' = any(vehicle_categories)
      or (cardinality(car_sizes) = 0 and cardinality(car_colors) = 0)
    );

create index if not exists wash_services_vehicle_categories_gin_idx
  on public.wash_services using gin (vehicle_categories);

-- Custom workspace category names are stored as normalized text values in the
-- service's category array. Allow those values on saved vehicle records too.
alter table public.vehicles
  drop constraint if exists vehicles_vehicle_category_check;

-- The service row owns the configured price. A wash may use any category listed
-- on that service, and historical washes keep the service-name/price snapshot.
create or replace function public.create_wash_with_vehicle(
  p_workspace_id uuid,
  p_wash_service_id uuid,
  p_vehicle_category text,
  p_notes text,
  p_registration_number text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_service_name text;
  v_vehicle_categories text[];
  v_service_price numeric;
  v_vehicle_id uuid;
  v_existing_category text;
  v_normalized_registration text;
  v_wash_record_id uuid;
begin
  if public.current_user_id() is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  p_vehicle_category := lower(btrim(coalesce(p_vehicle_category, '')));
  if p_vehicle_category = '' then
    raise exception 'Select a vehicle category' using errcode = '22023';
  end if;

  select
    wash_service.name,
    wash_service.vehicle_categories,
    wash_service.price
    into v_service_name, v_vehicle_categories, v_service_price
    from public.wash_services as wash_service
   where wash_service.id = p_wash_service_id
     and wash_service.workspace_id = p_workspace_id
     and p_vehicle_category = any(wash_service.vehicle_categories)
     and wash_service.archived_at is null;

  if v_service_name is null then
    raise exception 'Selected wash service is unavailable for this vehicle category' using errcode = '22023';
  end if;

  if v_service_price is null or v_service_price < 0 then
    raise exception 'Selected service has an invalid price' using errcode = '22023';
  end if;

  if nullif(btrim(coalesce(p_registration_number, '')), '') is not null then
    v_normalized_registration := upper(
      regexp_replace(btrim(p_registration_number), '[[:space:]-]+', '', 'g')
    );

    select vehicle.id, vehicle.vehicle_category
      into v_vehicle_id, v_existing_category
      from public.vehicles as vehicle
     where vehicle.workspace_id = p_workspace_id
       and vehicle.registration_number_normalized = v_normalized_registration
     for update;

    if found then
      if v_existing_category is not null and v_existing_category <> p_vehicle_category then
        raise exception 'Registration number is already saved under a different vehicle category'
          using errcode = '22023';
      end if;

      update public.vehicles
         set vehicle_category = p_vehicle_category,
             archived_at = null
       where id = v_vehicle_id
         and workspace_id = p_workspace_id;
    else
      begin
        insert into public.vehicles (
          workspace_id,
          registration_number,
          vehicle_category
        )
        values (
          p_workspace_id,
          btrim(p_registration_number),
          p_vehicle_category
        )
        returning id into v_vehicle_id;
      exception when unique_violation then
        select vehicle.id, vehicle.vehicle_category
          into v_vehicle_id, v_existing_category
          from public.vehicles as vehicle
         where vehicle.workspace_id = p_workspace_id
           and vehicle.registration_number_normalized = v_normalized_registration
         for update;

        if not found then
          raise;
        end if;
        if v_existing_category is not null and v_existing_category <> p_vehicle_category then
          raise exception 'Registration number is already saved under a different vehicle category'
            using errcode = '22023';
        end if;

        update public.vehicles
           set vehicle_category = p_vehicle_category,
               archived_at = null
         where id = v_vehicle_id
           and workspace_id = p_workspace_id;
      end;
    end if;
  end if;

  insert into public.wash_records (
    workspace_id,
    vehicle_id,
    service_name,
    price,
    vehicle_category,
    wash_service_id,
    notes,
    status
  )
  values (
    p_workspace_id,
    v_vehicle_id,
    v_service_name,
    v_service_price,
    p_vehicle_category,
    p_wash_service_id,
    nullif(btrim(coalesce(p_notes, '')), ''),
    'pending'
  )
  returning id into v_wash_record_id;

  return v_wash_record_id;
end;
$$;

revoke all on function public.create_wash_with_vehicle(uuid, uuid, text, text, text)
  from public, anon;
grant execute on function public.create_wash_with_vehicle(uuid, uuid, text, text, text)
  to authenticated;
