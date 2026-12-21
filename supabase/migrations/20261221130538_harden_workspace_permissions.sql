-- Exactly one owner row may exist per workspace.
create unique index workspace_members_one_owner_per_workspace
  on public.workspace_members (workspace_id)
  where role = 'owner';

-- Workspace creation is the one authenticated SECURITY DEFINER entry point.
-- It derives identity from the verified Clerk JWT; no caller-supplied user ID
-- or role is accepted. It is intentionally callable by authenticated users.
create or replace function public.create_workspace(
  p_name text,
  p_business_currency text default 'INR'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id text := public.current_user_id();
  v_workspace_id uuid;
  v_name text := btrim(coalesce(p_name, ''));
  v_currency text := upper(btrim(coalesce(p_business_currency, 'INR')));
  v_claims jsonb := auth.jwt();
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;

  if char_length(v_name) not between 1 and 120 then
    raise exception 'Workspace name must be between 1 and 120 characters'
      using errcode = '22023';
  end if;

  if v_currency !~ '^[A-Z]{3}$' then
    raise exception 'Currency must be a three-letter ISO code'
      using errcode = '22023';
  end if;

  insert into public.profiles (id, email, display_name)
  values (
    v_user_id,
    nullif(v_claims ->> 'email', ''),
    nullif(coalesce(v_claims ->> 'name', v_claims ->> 'full_name'), '')
  )
  on conflict (id) do nothing;

  insert into public.workspaces (name, created_by, business_currency)
  values (v_name, v_user_id, v_currency)
  returning id into v_workspace_id;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_workspace_id, v_user_id, 'owner');

  return v_workspace_id;
end;
$$;

revoke all on function public.create_workspace(text, text) from public, anon;
grant execute on function public.create_workspace(text, text) to authenticated;
