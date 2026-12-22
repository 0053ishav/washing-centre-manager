alter table public.payments
  add column if not exists paid_at timestamptz;

update public.payments
   set paid_at = created_at
 where paid_at is null;

alter table public.payments
  alter column paid_at set default now(),
  alter column paid_at set not null;

create index if not exists payments_workspace_paid_idx
  on public.payments (workspace_id, paid_at desc, id desc);
