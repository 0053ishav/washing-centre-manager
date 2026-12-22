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
      or (
        vehicle_category is distinct from 'car'
        and car_size is null
        and car_color is null
      )
    );

-- Keep vehicle creation and wash insertion atomic so a failed wash cannot leave
-- an orphan vehicle row. This is SECURITY INVOKER: existing RLS policies apply.
create or replace function public.create_wash_with_vehicle(
  p_workspace_id uuid,
  p_wash_service_id uuid,
  p_price numeric,
  p_vehicle_category text,
  p_notes text,
  p_registration_number text,
  p_car_size text,
  p_car_color text
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_service_name text;
  v_vehicle_id uuid;
  v_existing_category text;
  v_normalized_registration text;
  v_wash_record_id uuid;
begin
  if public.current_user_id() is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_vehicle_category not in ('car', 'bike', 'other') then
    raise exception 'Invalid vehicle category' using errcode = '22023';
  end if;
  if p_price is null or p_price < 0 then
    raise exception 'Price must be zero or greater' using errcode = '22023';
  end if;
  if p_car_size is not null and p_car_size not in ('small', 'big') then
    raise exception 'Invalid car size' using errcode = '22023';
  end if;
  if p_car_color is not null and p_car_color not in ('white', 'black', 'other') then
    raise exception 'Invalid car colour' using errcode = '22023';
  end if;
  if p_vehicle_category <> 'car' and (p_car_size is not null or p_car_color is not null) then
    raise exception 'Car size and colour are only valid for cars' using errcode = '22023';
  end if;

  select wash_service.name
    into v_service_name
    from public.wash_services as wash_service
   where wash_service.id = p_wash_service_id
     and wash_service.workspace_id = p_workspace_id
     and wash_service.vehicle_category = p_vehicle_category
     and wash_service.archived_at is null;

  if v_service_name is null then
    raise exception 'Selected wash service is unavailable' using errcode = '22023';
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
             car_size = case when p_vehicle_category = 'car' then coalesce(p_car_size, car_size) else null end,
             car_color = case when p_vehicle_category = 'car' then coalesce(p_car_color, car_color) else null end,
             archived_at = null
       where id = v_vehicle_id
         and workspace_id = p_workspace_id;
    else
      begin
        insert into public.vehicles (
          workspace_id,
          registration_number,
          vehicle_category,
          car_size,
          car_color
        )
        values (
          p_workspace_id,
          btrim(p_registration_number),
          p_vehicle_category,
          case when p_vehicle_category = 'car' then p_car_size else null end,
          case when p_vehicle_category = 'car' then p_car_color else null end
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
               car_size = case when p_vehicle_category = 'car' then coalesce(p_car_size, car_size) else null end,
               car_color = case when p_vehicle_category = 'car' then coalesce(p_car_color, car_color) else null end,
               archived_at = null
         where id = v_vehicle_id
           and workspace_id = p_workspace_id;
      end;
    end if;
  elsif p_vehicle_category = 'car' and (p_car_size is not null or p_car_color is not null) then
    insert into public.vehicles (
      workspace_id,
      vehicle_category,
      car_size,
      car_color
    )
    values (
      p_workspace_id,
      'car',
      p_car_size,
      p_car_color
    )
    returning id into v_vehicle_id;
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
    p_price,
    p_vehicle_category,
    p_wash_service_id,
    nullif(btrim(coalesce(p_notes, '')), ''),
    'pending'
  )
  returning id into v_wash_record_id;

  return v_wash_record_id;
end;
$$;

revoke all on function public.create_wash_with_vehicle(uuid, uuid, numeric, text, text, text, text, text)
  from public, anon;
grant execute on function public.create_wash_with_vehicle(uuid, uuid, numeric, text, text, text, text, text)
  to authenticated;
