# ADR-001: Public multi-tenant workspaces

- **Status:** Accepted
- **Date:** 2026-12-21
- **Supersedes:** The private two-account / single-workspace launch assumptions in the original project memo and PRD.

## Context

The product direction is a public multi-tenant application. Any user may create an account, create a workspace, and later add or invite other members. The application must not be hardcoded to the founder's family business or a pilot allowlist.

## Decision

1. Clerk is the identity provider. A Clerk user ID is the canonical application user ID.
2. Supabase trusts Clerk session JWTs through its Third-Party Auth integration.
3. A user may belong to more than one workspace.
4. A workspace creator becomes its owner through the authenticated create_workspace database function.
5. Workspace roles remain owner, manager, and viewer.
6. Owner-only workspace and membership administration is enforced by PostgreSQL RLS and trusted server-side operations, not by client-supplied role values.
7. All business records must include workspace_id and be protected by workspace-scoped RLS.
8. Car Wash Manager uses its own Clerk application and Supabase project. Truck Desk is a code-pattern reference only.

## Current implementation boundary

The mobile foundation loads Clerk-authenticated workspace memberships and supports creating a workspace. Member invitation delivery and acceptance, operational tables, and their policies are separate follow-up work; the presence of an invitations table alone does not mean the invitation workflow is complete.

## Security constraints

- Never ship a Clerk secret key or Supabase service-role key in the mobile bundle.
- Pass the current Clerk session JWT to Supabase through the Supabase client's accessToken callback.
- Do not authorize from Clerk user_metadata.
- Keep role assignment and workspace membership changes behind database policies or trusted server-side operations.
- Test cross-workspace access with multiple users before release.
