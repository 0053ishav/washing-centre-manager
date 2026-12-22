-- Operational data foundation for public multi-tenant workspaces.
-- Every operational record is workspace-scoped and protected by RLS.
-- Payments are append-only; corrections use the audited reversal function.

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  phone text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  constraint customers_name_length check (char_length(btrim(name)) between 1 and 160),
  constraint customers_phone_length check (phone is null or char_length(btrim(phone)) <= 40),
  constraint customers_workspace_id_id_key unique (workspace_id, id)
);

create index customers_workspace_created_idx on public.customers (workspace_id, created_at desc);
create index customers_workspace_name_idx on public.customers (workspace_id, lower(name));
create index customers_workspace_phone_idx on public.customers (workspace_id, regexp_replace(coalesce(phone, ''), '[^0-9+]', '', 'g')) where phone is not null;

create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  customer_id uuid,
  registration_number text not null,
  registration_number_normalized text generated always as (
    upper(regexp_replace(btrim(registration_number), '[[:space:]-]+', '', 'g'))
  ) stored,
  vehicle_type text,
  make_model text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  constraint vehicles_registration_length check (char_length(btrim(registration_number)) between 1 and 32),
  constraint vehicles_type_length check (vehicle_type is null or char_length(btrim(vehicle_type)) <= 60),
  constraint vehicles_make_model_length check (make_model is null or char_length(btrim(make_model)) <= 120),
  constraint vehicles_workspace_id_id_key unique (workspace_id, id),
  constraint vehicles_customer_same_workspace_fk foreign key (workspace_id, customer_id)
    references public.customers (workspace_id, id) on delete restrict
);

create unique index vehicles_workspace_registration_uidx on public.vehicles (workspace_id, registration_number_normalized);
create index vehicles_workspace_created_idx on public.vehicles (workspace_id, created_at desc);
create index vehicles_workspace_customer_idx on public.vehicles (workspace_id, customer_id) where customer_id is not null;

create table public.wash_records (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  vehicle_id uuid not null,
  customer_id uuid,
  service_name text not null,
  price numeric(12,2) not null,
  status text not null default 'pending',
  notes text,
  created_by text not null default public.current_user_id() references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  constraint wash_records_price_nonnegative check (price >= 0),
  constraint wash_records_status_check check (status in ('pending', 'in_progress', 'completed', 'cancelled')),
  constraint wash_records_service_name_length check (char_length(btrim(service_name)) between 1 and 120),
  constraint wash_records_workspace_id_id_key unique (workspace_id, id),
  constraint wash_records_vehicle_same_workspace_fk foreign key (workspace_id, vehicle_id)
    references public.vehicles (workspace_id, id) on delete restrict,
  constraint wash_records_customer_same_workspace_fk foreign key (workspace_id, customer_id)
    references public.customers (workspace_id, id) on delete restrict
);

create index wash_records_workspace_created_idx on public.wash_records (workspace_id, created_at desc, id desc);
create index wash_records_workspace_status_created_idx on public.wash_records (workspace_id, status, created_at desc, id desc);
create index wash_records_workspace_vehicle_created_idx on public.wash_records (workspace_id, vehicle_id, created_at desc);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  wash_record_id uuid not null,
  amount numeric(12,2) not null,
  payment_method text not null,
  received_by text not null default public.current_user_id() references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  reference_note text,
  reversed_at timestamptz,
  reversal_reason text,
  constraint payments_amount_positive check (amount > 0),
  constraint payments_method_check check (payment_method in ('cash', 'upi', 'card', 'other')),
  constraint payments_reversal_consistency check (
    (reversed_at is null and reversal_reason is null)
    or (reversed_at is not null and reversal_reason is not null and char_length(btrim(reversal_reason)) between 1 and 500)
  ),
  constraint payments_workspace_id_id_key unique (workspace_id, id),
  constraint payments_wash_same_workspace_fk foreign key (workspace_id, wash_record_id)
    references public.wash_records (workspace_id, id) on delete restrict
);

create index payments_workspace_created_idx on public.payments (workspace_id, created_at desc, id desc);
create index payments_workspace_wash_created_idx on public.payments (workspace_id, wash_record_id, created_at, id);

create or replace function private.set_updated_at()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function private.prevent_workspace_change()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.workspace_id is distinct from old.workspace_id then
    raise exception 'workspace_id cannot be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function private.prevent_wash_creator_change()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if new.created_by is distinct from old.created_by then
    raise exception 'created_by cannot be changed' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function private.set_updated_at() from public, anon, authenticated;
revoke all on function private.prevent_workspace_change() from public, anon, authenticated;
revoke all on function private.prevent_wash_creator_change() from public, anon, authenticated;

create trigger customers_set_updated_at before update on public.customers for each row execute function private.set_updated_at();
create trigger vehicles_set_updated_at before update on public.vehicles for each row execute function private.set_updated_at();
create trigger wash_records_set_updated_at before update on public.wash_records for each row execute function private.set_updated_at();

create trigger customers_prevent_workspace_change before update on public.customers for each row execute function private.prevent_workspace_change();
create trigger vehicles_prevent_workspace_change before update on public.vehicles for each row execute function private.prevent_workspace_change();
create trigger wash_records_prevent_workspace_change before update on public.wash_records for each row execute function private.prevent_workspace_change();
create trigger wash_records_prevent_creator_change before update on public.wash_records for each row execute function private.prevent_wash_creator_change();

alter table public.customers enable row level security;
alter table public.vehicles enable row level security;
alter table public.wash_records enable row level security;
alter table public.payments enable row level security;

grant select, insert, update on public.customers to authenticated;
grant select, insert, update on public.vehicles to authenticated;
grant select, insert, update on public.wash_records to authenticated;
grant select, insert on public.payments to authenticated;

create policy customers_select_member on public.customers for select to authenticated
  using (private.is_workspace_member(workspace_id));
create policy customers_insert_operator on public.customers for insert to authenticated
  with check (private.has_workspace_role(workspace_id, array['owner', 'manager']::text[]));
create policy customers_update_operator on public.customers for update to authenticated
  using (private.has_workspace_role(workspace_id, array['owner', 'manager']::text[]))
  with check (private.has_workspace_role(workspace_id, array['owner', 'manager']::text[]));

create policy vehicles_select_member on public.vehicles for select to authenticated
  using (private.is_workspace_member(workspace_id));
create policy vehicles_insert_operator on public.vehicles for insert to authenticated
  with check (private.has_workspace_role(workspace_id, array['owner', 'manager']::text[]));
create policy vehicles_update_operator on public.vehicles for update to authenticated
  using (private.has_workspace_role(workspace_id, array['owner', 'manager']::text[]))
  with check (private.has_workspace_role(workspace_id, array['owner', 'manager']::text[]));

create policy wash_records_select_member on public.wash_records for select to authenticated
  using (private.is_workspace_member(workspace_id));
create policy wash_records_insert_operator on public.wash_records for insert to authenticated
  with check (
    private.has_workspace_role(workspace_id, array['owner', 'manager']::text[])
    and created_by = public.current_user_id()
  );
create policy wash_records_update_operator on public.wash_records for update to authenticated
  using (private.has_workspace_role(workspace_id, array['owner', 'manager']::text[]))
  with check (private.has_workspace_role(workspace_id, array['owner', 'manager']::text[]));

create policy payments_select_member on public.payments for select to authenticated
  using (private.is_workspace_member(workspace_id));
create policy payments_insert_operator on public.payments for insert to authenticated
  with check (
    private.has_workspace_role(workspace_id, array['owner', 'manager']::text[])
    and received_by = public.current_user_id()
  );

create or replace function public.reverse_payment(p_payment_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_workspace_id uuid;
begin
  if public.current_user_id() is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) not between 1 and 500 then
    raise exception 'A reversal reason between 1 and 500 characters is required' using errcode = '22023';
  end if;

  select p.workspace_id into v_workspace_id
    from public.payments p where p.id = p_payment_id;
  if v_workspace_id is null then
    raise exception 'Payment not found' using errcode = 'P0002';
  end if;
  if not private.has_workspace_role(v_workspace_id, array['owner', 'manager']::text[]) then
    raise exception 'Insufficient workspace permissions' using errcode = '42501';
  end if;

  update public.payments
     set reversed_at = now(), reversal_reason = btrim(p_reason)
   where id = p_payment_id and reversed_at is null;
  if not found then
    raise exception 'Payment is already reversed' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.reverse_payment(uuid, text) from public, anon;
grant execute on function public.reverse_payment(uuid, text) to authenticated;
