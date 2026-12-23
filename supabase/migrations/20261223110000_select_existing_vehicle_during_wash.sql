-- Allow the New Wash flow to select an existing saved vehicle, including
-- vehicles without a registration number, without duplicating vehicle rows.
create or replace function public.create_wash_with_vehicle(
  p_workspace_id uuid,
  p_wash_service_id uuid,
  p_vehicle_category text,
  p_notes text,
  p_registration_number text,
  p_customer_id uuid,
  p_vehicle_id uuid
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_vehicle_category text;
  v_vehicle_customer_id uuid;
  v_wash_id uuid;
begin
  if p_vehicle_id is null then
    return public.create_wash_with_vehicle(
      p_workspace_id, p_wash_service_id, p_vehicle_category,
      p_notes, p_registration_number, p_customer_id
    );
  end if;

  if nullif(btrim(coalesce(p_registration_number, '')), '') is not null then
    raise exception 'Choose an existing vehicle or enter a new registration number, not both'
      using errcode = '22023';
  end if;

  select vehicle.vehicle_category, vehicle.customer_id
    into v_vehicle_category, v_vehicle_customer_id
    from public.vehicles vehicle
   where vehicle.id = p_vehicle_id
     and vehicle.workspace_id = p_workspace_id
     and vehicle.archived_at is null
   for update;

  if not found then
    raise exception 'Selected vehicle is unavailable in this workspace' using errcode = '22023';
  end if;
  if v_vehicle_category is not null and v_vehicle_category <> p_vehicle_category then
    raise exception 'Selected vehicle belongs to a different category' using errcode = '22023';
  end if;
  if p_customer_id is not null and v_vehicle_customer_id is not null
     and p_customer_id <> v_vehicle_customer_id then
    raise exception 'Selected vehicle is already linked to another customer'
      using errcode = '22023';
  end if;

  v_wash_id := public.create_wash_with_vehicle(
    p_workspace_id, p_wash_service_id, p_vehicle_category,
    p_notes, null, coalesce(p_customer_id, v_vehicle_customer_id)
  );

  update public.wash_records
     set vehicle_id = p_vehicle_id
   where id = v_wash_id
     and workspace_id = p_workspace_id;

  return v_wash_id;
end;
$$;

revoke all on function public.create_wash_with_vehicle(uuid, uuid, text, text, text, uuid, uuid)
  from public, anon;
grant execute on function public.create_wash_with_vehicle(uuid, uuid, text, text, text, uuid, uuid)
  to authenticated;
