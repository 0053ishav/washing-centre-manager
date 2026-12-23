-- Resolve the output-column/table-column name collision in the invitation upsert.
-- Keep the public RPC response column names unchanged.
create or replace function private.create_workspace_invitation(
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
as $function$
#variable_conflict use_column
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

  if char_length(v_email) > 254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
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
    workspace_id,
    email,
    role,
    token_hash,
    invited_by,
    expires_at,
    revoked_at,
    accepted_at,
    accepted_by
  )
  values (
    p_workspace_id,
    v_email,
    p_role,
    v_token_hash,
    public.current_user_id(),
    v_expires_at,
    null,
    null,
    null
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

  return query
  select v_invitation_id, v_token, v_email, p_role, v_expires_at;
end;
$function$;
