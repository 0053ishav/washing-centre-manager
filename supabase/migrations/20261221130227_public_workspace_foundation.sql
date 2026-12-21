-- Workspace identity and multi-tenant foundation.
-- Clerk user IDs are stored as text and resolved from the verified JWT subject.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create table public.profiles (
  id text primary key,
  email text,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_id_nonempty check (length(btrim(id)) > 0)
);

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_by text not null references public.profiles(id) on delete restrict,
  business_currency char(3) not null default 'INR',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint workspaces_name_length check (char_length(btrim(name)) between 1 and 120),
  constraint workspaces_currency_format check (business_currency ~ '^[A-Z]{3}$')
);

create table public.workspace_members (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id text not null references public.profiles(id) on delete cascade,
  role text not null,
  created_at timestamptz not null default now(),
  constraint workspace_members_role_check check (role in ('owner', 'manager', 'viewer')),
  constraint workspace_members_workspace_id_user_id_key unique (workspace_id, user_id)
);

create index workspace_members_user_id_idx
  on public.workspace_members (user_id);

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;

create or replace function public.current_user_id()
returns text
language sql
stable
set search_path = ''
as $$
  select nullif(auth.jwt() ->> 'sub', '');
$$;

revoke all on function public.current_user_id() from public, anon;
grant execute on function public.current_user_id() to authenticated;

-- These SECURITY DEFINER helpers live outside the exposed API schemas.
-- Their fixed empty search_path and explicit grants are intentional: they
-- avoid recursive RLS checks while keeping anonymous callers out.
create or replace function private.has_workspace_role(
  p_workspace_id uuid,
  p_roles text[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members wm
    where wm.workspace_id = p_workspace_id
      and wm.user_id = public.current_user_id()
      and wm.role = any (p_roles)
  );
$$;

create or replace function private.is_workspace_member(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members wm
    where wm.workspace_id = p_workspace_id
      and wm.user_id = public.current_user_id()
  );
$$;

create or replace function private.shares_workspace_with(p_user_id text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.workspace_members mine
    join public.workspace_members theirs
      on theirs.workspace_id = mine.workspace_id
    where mine.user_id = public.current_user_id()
      and theirs.user_id = p_user_id
  );
$$;

revoke all on function private.has_workspace_role(uuid, text[]) from public, anon;
revoke all on function private.is_workspace_member(uuid) from public, anon;
revoke all on function private.shares_workspace_with(text) from public, anon;
grant execute on function private.has_workspace_role(uuid, text[]) to authenticated;
grant execute on function private.is_workspace_member(uuid) to authenticated;
grant execute on function private.shares_workspace_with(text) to authenticated;

grant select, insert, update on public.profiles to authenticated;
grant select, update on public.workspaces to authenticated;
grant select, insert, update, delete on public.workspace_members to authenticated;

create policy profiles_insert_self
  on public.profiles for insert to authenticated
  with check (id = public.current_user_id());

create policy profiles_select_self_or_workspace_peer
  on public.profiles for select to authenticated
  using (
    id = public.current_user_id()
    or private.shares_workspace_with(id)
  );

create policy profiles_update_self
  on public.profiles for update to authenticated
  using (id = public.current_user_id())
  with check (id = public.current_user_id());

create policy workspaces_select_member
  on public.workspaces for select to authenticated
  using (private.is_workspace_member(id));

create policy workspaces_update_owner
  on public.workspaces for update to authenticated
  using (private.has_workspace_role(id, array['owner']::text[]))
  with check (private.has_workspace_role(id, array['owner']::text[]));

create policy workspace_members_select_member
  on public.workspace_members for select to authenticated
  using (private.is_workspace_member(workspace_id));

create policy workspace_members_insert_owner
  on public.workspace_members for insert to authenticated
  with check (
    private.has_workspace_role(workspace_id, array['owner']::text[])
    and role in ('manager', 'viewer')
    and user_id <> public.current_user_id()
  );

create policy workspace_members_update_owner
  on public.workspace_members for update to authenticated
  using (
    private.has_workspace_role(workspace_id, array['owner']::text[])
    and role <> 'owner'
    and user_id <> public.current_user_id()
  )
  with check (
    private.has_workspace_role(workspace_id, array['owner']::text[])
    and role in ('manager', 'viewer')
    and user_id <> public.current_user_id()
  );

create policy workspace_members_delete_owner
  on public.workspace_members for delete to authenticated
  using (
    private.has_workspace_role(workspace_id, array['owner']::text[])
    and role <> 'owner'
    and user_id <> public.current_user_id()
  );
