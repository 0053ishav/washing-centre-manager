-- Cover frequently joined/referenced foreign keys and avoid unindexed FK scans.
create index if not exists workspaces_created_by_idx
  on public.workspaces (created_by);

create index if not exists workspace_invitations_invited_by_idx
  on public.workspace_invitations (invited_by);

create index if not exists workspace_invitations_accepted_by_idx
  on public.workspace_invitations (accepted_by);
