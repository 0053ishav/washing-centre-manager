-- Secure workspace invitations and membership administration.
-- All invitation tokens are random, stored only as SHA-256 hashes, and expire after seven days.

alter table public.workspace_invitations
  add column if not exists revoked_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

create unique index if not exists workspace_invitations_one_open_per_email
  on public.workspace_invitations (workspace_id, email)
  where accepted_at is null and revoked_at is null;

-- Memberships can no longer be created or role-edited through direct table writes.
-- Workspace creation and invitation acceptance are the only membership creation paths.
drop policy if exists workspace_members_insert_owner on public.workspace_members;
drop policy if exists workspace_members_update_owner on public.workspace_members;
revoke insert, update, delete on public.workspace_members from authenticated;
grant select on public.workspace_members to authenticated;

-- Invitation rows are read-only to owners. Mutations go through audited RPCs.
drop policy if exists workspace_invitations_owner_insert on public.workspace_invitations;
drop policy if exists workspace_invitations_owner_delete on public.workspace_invitations;
revoke insert, update, delete on public.workspace_invitations from authenticated;
grant select on public.workspace_invitations to authenticated;

create or replace function public.create_workspace_invitation(
  p_workspace_id uuid,
  p_email text,
  p_role text
)
returns table (
  invitation_id uuid,
  token text,
  email text,
  role text,
  expires_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_token text;
  v_token_hash text;
  v_expires_at timestamptz := now() + interval '7 days';
  v_invitation_id uuid;
begin
  if public.current_user_id() is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if not private.has_workspace_role(p_workspace_id, array['owner']::text[]) then
    raise exception 'Only the workspace owner can invite members' using errcode = '42501';
  end if;

  if char_length(v_email) > 254
     or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Enter a valid email address' using errcode = '22023';
  end if;

  if p_role is null or p_role not in ('manager', 'viewer') then
    raise exception 'Invitations can only assign manager or viewer roles' using errcode = '22023';
  end if;

  if exists (
    select 1
    from public.workspace_members wm
    join public.profiles p on p.id = wm.user_id
    where wm.workspace_id = p_workspace_id
      and lower(coalesce(p.email, '')) = v_email
  ) then
    raise exception 'This email already belongs to the workspace' using errcode = '23505';
  end if;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  v_token_hash := encode(extensions.digest(convert_to(v_token, 'UTF8'), 'sha256'), 'hex');

  insert into public.workspace_invitations (
    workspace_id, email, role, token_hash, invited_by, expires_at, revoked_at, accepted_at, accepted_by
  )
  values (
    p_workspace_id, v_email, p_role, v_token_hash, public.current_user_id(), v_expires_at, null, null, null
  )
  on conflict (workspace_id, email)
    where accepted_at is null and revoked_at is null
  do update set
    role = excluded.role,
    token_hash = excluded.token_hash,
    invited_by = excluded.invited_by,
    expires_at = excluded.expires_at,
    created_at = now(),
    updated_at = now()
  returning id into v_invitation_id;

  return query select v_invitation_id, v_token, v_email, p_role, v_expires_at;
end;
$$;

create or replace function public.resend_workspace_invitation(p_invitation_id uuid)
returns table (
  invitation_id uuid,
  token text,
  email text,
  role text,
  expires_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace_id uuid;
  v_email text;
  v_role text;
  v_token text;
  v_expires_at timestamptz := now() + interval '7 days';
begin
  if public.current_user_id() is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  select wi.workspace_id, wi.email, wi.role
    into v_workspace_id, v_email, v_role
  from public.workspace_invitations wi
  where wi.id = p_invitation_id
    and wi.accepted_at is null
    and wi.revoked_at is null
  for update;

  if v_workspace_id is null then
    raise exception 'Pending invitation not found' using errcode = 'P0002';
  end if;

  if not private.has_workspace_role(v_workspace_id, array['owner']::text[]) then
    raise exception 'Only the workspace owner can resend invitations' using errcode = '42501';
  end if;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');

  update public.workspace_invitations
     set token_hash = encode(extensions.digest(convert_to(v_token, 'UTF8'), 'sha256'), 'hex'),
         invited_by = public.current_user_id(),
         expires_at = v_expires_at,
         updated_at = now()
   where id = p_invitation_id;

  return query select p_invitation_id, v_token, v_email, v_role, v_expires_at;
end;
$$;

create or replace function public.revoke_workspace_invitation(p_invitation_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace_id uuid;
begin
  if public.current_user_id() is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  select wi.workspace_id into v_workspace_id
  from public.workspace_invitations wi
  where wi.id = p_invitation_id
    and wi.accepted_at is null
    and wi.revoked_at is null
  for update;

  if v_workspace_id is null then
    raise exception 'Pending invitation not found' using errcode = 'P0002';
  end if;

  if not private.has_workspace_role(v_workspace_id, array['owner']::text[]) then
    raise exception 'Only the workspace owner can revoke invitations' using errcode = '42501';
  end if;

  update public.workspace_invitations
     set revoked_at = now(), updated_at = now()
   where id = p_invitation_id;
end;
$$;

create or replace function public.remove_workspace_member(p_membership_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace_id uuid;
  v_user_id text;
  v_role text;
begin
  if public.current_user_id() is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  select wm.workspace_id, wm.user_id, wm.role
    into v_workspace_id, v_user_id, v_role
  from public.workspace_members wm
  where wm.id = p_membership_id
  for update;

  if v_workspace_id is null then
    raise exception 'Workspace member not found' using errcode = 'P0002';
  end if;

  if not private.has_workspace_role(v_workspace_id, array['owner']::text[]) then
    raise exception 'Only the workspace owner can remove members' using errcode = '42501';
  end if;

  if v_role = 'owner' or v_user_id = public.current_user_id() then
    raise exception 'The workspace owner cannot be removed' using errcode = '42501';
  end if;

  delete from public.workspace_members where id = p_membership_id;
end;
$$;

-- This RPC is callable only by the Edge Function after it verifies the Clerk
-- user and one of that user's verified email addresses with Clerk's backend API.
create or replace function public.accept_workspace_invitation(
  p_token text,
  p_user_id text,
  p_verified_email text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_invitation public.workspace_invitations%rowtype;
  v_email text := lower(btrim(coalesce(p_verified_email, '')));
  v_token_hash text;
begin
  if p_user_id is null or btrim(p_user_id) = '' then
    raise exception 'Verified user identity is required' using errcode = '28000';
  end if;

  if p_token is null or char_length(p_token) < 32 or char_length(p_token) > 256 then
    raise exception 'Invalid invitation link' using errcode = '22023';
  end if;

  v_token_hash := encode(extensions.digest(convert_to(btrim(p_token), 'UTF8'), 'sha256'), 'hex');

  select wi.* into v_invitation
  from public.workspace_invitations wi
  where wi.token_hash = v_token_hash
  for update;

  if not found then
    raise exception 'Invitation not found or link is invalid' using errcode = 'P0002';
  end if;

  if v_invitation.accepted_at is not null then
    raise exception 'This invitation has already been used' using errcode = '22023';
  end if;

  if v_invitation.revoked_at is not null then
    raise exception 'This invitation has been revoked' using errcode = '22023';
  end if;

  if v_invitation.expires_at <= now() then
    raise exception 'This invitation has expired' using errcode = '22023';
  end if;

  if v_email = '' or v_email <> v_invitation.email then
    raise exception 'Sign in with the email address that received this invitation' using errcode = '42501';
  end if;

  if v_invitation.role not in ('manager', 'viewer') then
    raise exception 'Invitation role is invalid' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.workspace_members wm
    where wm.workspace_id = v_invitation.workspace_id and wm.user_id = p_user_id
  ) then
    raise exception 'You are already a member of this workspace' using errcode = '23505';
  end if;

  insert into public.profiles (id, email)
  values (p_user_id, v_email)
  on conflict (id) do update
    set email = excluded.email, updated_at = now();

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_invitation.workspace_id, p_user_id, v_invitation.role);

  update public.workspace_invitations
     set accepted_at = now(), accepted_by = p_user_id, updated_at = now()
   where id = v_invitation.id;

  return v_invitation.workspace_id;
end;
$$;

revoke all on function public.create_workspace_invitation(uuid, text, text) from public, anon;
revoke all on function public.resend_workspace_invitation(uuid) from public, anon;
revoke all on function public.revoke_workspace_invitation(uuid) from public, anon;
revoke all on function public.remove_workspace_member(uuid) from public, anon;
revoke all on function public.accept_workspace_invitation(text, text, text) from public, anon, authenticated;

grant execute on function public.create_workspace_invitation(uuid, text, text) to authenticated;
grant execute on function public.resend_workspace_invitation(uuid) to authenticated;
grant execute on function public.revoke_workspace_invitation(uuid) to authenticated;
grant execute on function public.remove_workspace_member(uuid) to authenticated;
grant execute on function public.accept_workspace_invitation(text, text, text) to service_role;
