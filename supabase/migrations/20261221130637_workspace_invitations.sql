create table public.workspace_invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  email text not null,
  role text not null,
  token_hash text not null unique,
  invited_by text not null references public.profiles(id) on delete restrict,
  expires_at timestamptz not null,
  accepted_at timestamptz,
  accepted_by text references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint workspace_invitations_email_normalized
    check (email = lower(btrim(email))),
  constraint workspace_invitations_role_check
    check (role in ('manager', 'viewer')),
  constraint workspace_invitations_acceptance_pair
    check (
      (accepted_at is null and accepted_by is null)
      or
      (accepted_at is not null and accepted_by is not null)
    )
);

create index workspace_invitations_pending_email_idx
  on public.workspace_invitations (email)
  where accepted_at is null;

create index workspace_invitations_workspace_idx
  on public.workspace_invitations (workspace_id, created_at desc);

alter table public.workspace_invitations enable row level security;

grant select, insert, delete on public.workspace_invitations to authenticated;

create policy workspace_invitations_owner_select
  on public.workspace_invitations for select to authenticated
  using (private.has_workspace_role(workspace_id, array['owner']::text[]));

create policy workspace_invitations_owner_insert
  on public.workspace_invitations for insert to authenticated
  with check (
    private.has_workspace_role(workspace_id, array['owner']::text[])
    and invited_by = public.current_user_id()
    and expires_at > now()
    and accepted_at is null
    and accepted_by is null
  );

create policy workspace_invitations_owner_delete
  on public.workspace_invitations for delete to authenticated
  using (
    private.has_workspace_role(workspace_id, array['owner']::text[])
    and accepted_at is null
  );

-- Invitation delivery and acceptance are deliberately not implemented here.
-- Acceptance must be added as a separate trusted, token-verifying operation.
