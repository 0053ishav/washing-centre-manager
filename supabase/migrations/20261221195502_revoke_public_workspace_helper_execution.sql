-- Private RLS helpers must not be executable by PUBLIC or anonymous users.
-- Authenticated callers retain EXECUTE because workspace RLS policies use them.
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

revoke all on function private.has_workspace_role(uuid, text[]) from public, anon;
revoke all on function private.is_workspace_member(uuid) from public, anon;
revoke all on function private.shares_workspace_with(text) from public, anon;

grant execute on function private.has_workspace_role(uuid, text[]) to authenticated;
grant execute on function private.is_workspace_member(uuid) to authenticated;
grant execute on function private.shares_workspace_with(text) to authenticated;
