# Car Wash Manager

A cloud-first, multi-tenant car wash operations app built with Expo, React Native, TypeScript, Clerk, and Supabase.

## Project Structure

- `apps/mobile` — Android-first Expo application
- `supabase/migrations` — version-controlled SQL migrations for workspace identity, authorization, and invitations
- `docs` — architecture and implementation decisions

## Development

This repository uses pnpm workspaces.

1. Install dependencies from the repository root with `pnpm install`.
2. Copy `apps/mobile/.env.example` to `apps/mobile/.env`.
3. Set the Clerk publishable key and the dedicated Car Wash Manager Supabase URL and publishable key.
4. Run the development app with `pnpm --filter mobile start:dev`.

## Authentication and workspaces

- Clerk owns user authentication and session persistence.
- Supabase trusts Clerk session JWTs through its Third-Party Auth integration.
- The mobile Supabase client receives the current Clerk token through its `accessToken` callback.
- A signed-in user without a workspace is guided through workspace creation.
- Workspace creation runs through the authenticated `create_workspace` database function; the client never assigns its own role.
- Every workspace-owned record must be protected by workspace-scoped RLS.

Enable Clerk's Native API for the Expo application and configure the Clerk provider under Supabase Authentication → Third-Party Auth before testing database access.

Never add a Supabase service-role key or Clerk secret key to the mobile app.
