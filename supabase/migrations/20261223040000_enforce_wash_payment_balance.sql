-- Prevent payments from exceeding a wash's remaining balance.
-- The wash row lock serializes concurrent payment inserts for the same job.
create or replace function private.enforce_wash_payment_balance()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_price numeric(12,2);
  v_status text;
  v_paid numeric(12,2);
begin
  if new.amount is null or new.amount <= 0 then
    raise exception 'Payment amount must be greater than zero' using errcode = '22023';
  end if;

  select wr.price, wr.status
    into v_price, v_status
    from public.wash_records as wr
   where wr.id = new.wash_record_id
     and wr.workspace_id = new.workspace_id
   for update;

  if not found then
    raise exception 'Wash record not found' using errcode = 'P0002';
  end if;

  if v_status = 'cancelled' then
    raise exception 'A cancelled wash cannot receive a payment' using errcode = '22023';
  end if;

  select coalesce(sum(p.amount), 0)
    into v_paid
    from public.payments as p
   where p.workspace_id = new.workspace_id
     and p.wash_record_id = new.wash_record_id
     and p.reversed_at is null;

  if new.amount > greatest(v_price - v_paid, 0) then
    raise exception 'Payment exceeds the outstanding balance of %', greatest(v_price - v_paid, 0)
      using errcode = '22023';
  end if;

  return new;
end;
$$;

revoke all on function private.enforce_wash_payment_balance() from public, anon, authenticated;

create trigger payments_enforce_wash_balance
before insert on public.payments
for each row execute function private.enforce_wash_payment_balance();
