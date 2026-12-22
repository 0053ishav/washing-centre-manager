create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  category text not null check (category in ('electricity','water','cleaning_supplies','maintenance','rent','wages','other')),
  amount numeric(12,2) not null check (amount > 0),
  spent_at timestamptz not null default now(),
  description text,
  created_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists expenses_workspace_spent_at_idx
  on public.expenses (workspace_id, spent_at desc);

alter table public.expenses enable row level security;

create policy expenses_select_member
  on public.expenses for select to authenticated
  using (private.is_workspace_member(workspace_id));

create policy expenses_insert_operator
  on public.expenses for insert to authenticated
  with check (
    private.has_workspace_role(workspace_id, array['owner','manager']::text[])
    and created_by = public.current_user_id()
  );

create policy expenses_update_operator
  on public.expenses for update to authenticated
  using (private.has_workspace_role(workspace_id, array['owner','manager']::text[]))
  with check (private.has_workspace_role(workspace_id, array['owner','manager']::text[]));

create policy expenses_delete_operator
  on public.expenses for delete to authenticated
  using (private.has_workspace_role(workspace_id, array['owner','manager']::text[]));

grant select, insert, update, delete on public.expenses to authenticated;
