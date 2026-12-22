-- Car size and colour are service pricing dimensions, not vehicle details.
-- Keep the old vehicle columns in place for non-destructive compatibility; the app
-- no longer reads or writes them. New service variants own the pricing attributes.
alter table public.wash_services
  add column car_size text,
  add column car_color text;

drop index if exists public.wash_services_workspace_active_name_uidx;
create unique index wash_services_workspace_active_variant_uidx
  on public.wash_services (
    workspace_id,
    lower(btrim(name)),
    coalesce(car_size, ''),
    coalesce(car_color, '')
  )
  where archived_at is null;

alter table public.wash_services
  add constraint wash_services_car_size_check
    check (car_size is null or car_size in ('small', 'big')),
  add constraint wash_services_car_color_check
    check (car_color is null or car_color in ('white', 'black', 'other')),
  add constraint wash_services_car_attributes_only_for_cars_check
    check (
      vehicle_category = 'car'
      or (car_size is null and car_color is null)
    ),
  add constraint wash_services_car_attributes_pair_check
    check ((car_size is null) = (car_color is null));

-- Replace the old RPC signature. The database reads the authoritative service
-- price and variant, so the client cannot submit a different default price.
drop function if exists public.create_wash_with_vehicle(uuid, uuid, numeric, text, text, text, text, text);

create function public.create_wash_with_vehicle(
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
  v_service_size text;
  v_service_color text;
  v_service_price numeric;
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

  select
    wash_service.name,
    wash_service.car_size,
    wash_service.car_color,
    wash_service.price
    into v_service_name, v_service_size, v_service_color, v_service_price
    from public.wash_services as wash_service
   where wash_service.id = p_wash_service_id
     and wash_service.workspace_id = p_workspace_id
     and wash_service.vehicle_category = p_vehicle_category
     and wash_service.archived_at is null;

  if v_service_name is null then
    raise exception 'Selected wash service is unavailable' using errcode = '22023';
  end if;

  if v_service_price is null or v_service_price < 0 then
    raise exception 'Selected service has an invalid price' using errcode = '22023';
  end if;

  if p_vehicle_category = 'car' and v_service_size is not null and v_service_color is not null then
    v_service_name := v_service_name || ' (' ||
      case when v_service_size = 'small' then 'Small' else 'Big' end || ', ' ||
      case
        when v_service_color = 'white' then 'White'
        when v_service_color = 'black' then 'Black'
        else 'Other colour'
      end || ')';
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
