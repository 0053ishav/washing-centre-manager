-- Run with: supabase test db
-- These tests use isolated fixtures and roll back all changes.
begin;
create extension if not exists pgtap with schema extensions;
select extensions.plan(7);

insert into public.profiles (id, email) values
  ('test-cwm-owner', 'owner@example.invalid'),
  ('test-cwm-manager', 'manager@example.invalid'),
  ('test-cwm-outsider', 'outsider@example.invalid');

insert into public.workspaces (id, name, created_by) values
  ('10000000-0000-4000-8000-000000000001', 'CWM Test A', 'test-cwm-owner'),
  ('10000000-0000-4000-8000-000000000002', 'CWM Test B', 'test-cwm-outsider');

insert into public.workspace_members (workspace_id, user_id, role) values
  ('10000000-0000-4000-8000-000000000001', 'test-cwm-owner', 'owner'),
  ('10000000-0000-4000-8000-000000000001', 'test-cwm-manager', 'manager'),
  ('10000000-0000-4000-8000-000000000002', 'test-cwm-outsider', 'owner');

insert into public.customers (id, workspace_id, name) values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Workspace A Customer'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', 'Workspace B Customer');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"test-cwm-owner","role":"authenticated"}', true);

select extensions.is(
  (select count(*)::integer from public.customers where workspace_id = '10000000-0000-4000-8000-000000000001'),
  1,
  'Owner can read customers in their own workspace'
);
select extensions.is(
  (select count(*)::integer from public.customers where workspace_id = '10000000-0000-4000-8000-000000000002'),
  0,
  'Owner cannot read another workspace customer records'
);

select set_config('request.jwt.claims', '{"sub":"test-cwm-manager","role":"authenticated"}', true);
select extensions.lives_ok(
  $$insert into public.customers (workspace_id, name) values ('10000000-0000-4000-8000-000000000001', 'Manager-created customer')$$,
  'Manager can create customers in their workspace'
);
select extensions.throws_ok(
  $$insert into public.workspace_members (workspace_id, user_id, role) values ('10000000-0000-4000-8000-000000000001', 'test-cwm-outsider', 'manager')$$,
  '42501',
  null,
  'Manager cannot add workspace members'
);
select extensions.is(
  (with changed as (
    update public.workspaces set name = 'Manager changed this'
     where id = '10000000-0000-4000-8000-000000000001'
     returning 1
  ) select count(*)::integer from changed),
  0,
  'Manager cannot update owner-only workspace settings'
);
select extensions.throws_ok(
  $$insert into public.vehicles (workspace_id, customer_id, registration_number) values ('10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002', null)$$,
  '23503',
  null,
  'Vehicle cannot reference a customer from another workspace'
);
select extensions.is(
  (select count(*)::integer from public.customers where workspace_id = '10000000-0000-4000-8000-000000000002'),
  0,
  'Manager cannot read another workspace customer records'
);

select * from extensions.finish();
rollback;
