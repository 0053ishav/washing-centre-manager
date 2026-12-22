-- Keep privileged invitation and membership functions out of the exposed public API schema.
-- Public RPCs below are SECURITY INVOKER wrappers; authorization and privileged writes
-- remain inside private SECURITY DEFINER functions with explicit grants.

alter function public.create_workspace_invitation(uuid, text, text) set schema private;
alter function public.resend_workspace_invitation(uuid) set schema private;
alter function public.revoke_workspace_invitation(uuid) set schema private;
alter function public.remove_workspace_member(uuid) set schema private;
alter function public.accept_workspace_invitation(text, text, text) set schema private;

grant usage on schema private to authenticated, service_role;

revoke all on function private.create_workspace_invitation(uuid, text, text) from public, anon;
revoke all on function private.resend_workspace_invitation(uuid) from public, anon;
revoke all on function private.revoke_workspace_invitation(uuid) from public, anon;
revoke all on function private.remove_workspace_member(uuid) from public, anon;
revoke all on function private.accept_workspace_invitation(text, text, text) from public, anon, authenticated;

grant execute on function private.create_workspace_invitation(uuid, text, text) to authenticated;
grant execute on function private.resend_workspace_invitation(uuid) to authenticated;
grant execute on function private.revoke_workspace_invitation(uuid) to authenticated;
grant execute on function private.remove_workspace_member(uuid) to authenticated;
grant execute on function private.accept_workspace_invitation(text, text, text) to service_role;

create or replace function public.create_workspace_invitation(p_workspace_id uuid, p_email text, p_role text)
returns table (invitation_id uuid, token text, email text, role text, expires_at timestamptz)
language sql
security invoker
set search_path = ''
as $$
  select * from private.create_workspace_invitation(p_workspace_id, p_email, p_role);
$$;

create or replace function public.resend_workspace_invitation(p_invitation_id uuid)
returns table (invitation_id uuid, token text, email text, role text, expires_at timestamptz)
language sql
security invoker
set search_path = ''
as $$
  select * from private.resend_workspace_invitation(p_invitation_id);
$$;

create or replace function public.revoke_workspace_invitation(p_invitation_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.revoke_workspace_invitation(p_invitation_id);
$$;

create or replace function public.remove_workspace_member(p_membership_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  select private.remove_workspace_member(p_membership_id);
$$;

create or replace function public.accept_workspace_invitation(p_token text, p_user_id text, p_verified_email text)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  select private.accept_workspace_invitation(p_token, p_user_id, p_verified_email);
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
