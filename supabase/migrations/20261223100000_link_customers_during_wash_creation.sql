-- Optional customer linking for the fast New Wash flow.
-- Keep the existing five-argument RPC for compatibility with older app builds.
create or replace function public.create_wash_with_vehicle(
  p_workspace_id uuid,
  p_wash_service_id uuid,
  p_vehicle_category text,
  p_notes text,
  p_registration_number text,
  p_customer_id uuid
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_wash_id uuid;
  v_vehicle_id uuid;
  v_existing_customer_id uuid;
begin
  if public.current_user_id() is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if p_customer_id is not null then
    perform 1 from public.customers
     where id = p_customer_id
       and workspace_id = p_workspace_id
       and archived_at is null;
    if not found then
      raise exception 'Selected customer is unavailable in this workspace' using errcode = '22023';
    end if;
  end if;

  v_wash_id := public.create_wash_with_vehicle(
    p_workspace_id,
    p_wash_service_id,
    p_vehicle_category,
    p_notes,
    p_registration_number
  );

  update public.wash_records
     set customer_id = p_customer_id
   where id = v_wash_id
     and workspace_id = p_workspace_id
  returning vehicle_id into v_vehicle_id;

  if v_vehicle_id is not null and p_customer_id is not null then
    select customer_id into v_existing_customer_id
      from public.vehicles
     where id = v_vehicle_id
       and workspace_id = p_workspace_id
     for update;

    if v_existing_customer_id is not null and v_existing_customer_id <> p_customer_id then
      raise exception 'This vehicle is already linked to another customer. Update the vehicle record first.'
        using errcode = '22023';
    end if;

    update public.vehicles
       set customer_id = p_customer_id,
           archived_at = null
     where id = v_vehicle_id
       and workspace_id = p_workspace_id;
  end if;

  return v_wash_id;
end;
$$;

revoke all on function public.create_wash_with_vehicle(uuid, uuid, text, text, text, uuid)
  from public, anon;
grant execute on function public.create_wash_with_vehicle(uuid, uuid, text, text, text, uuid)
  to authenticated;
