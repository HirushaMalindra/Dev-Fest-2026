-- Demo seed for a synthetic-data-only local Supabase project.
-- The fixed UUID is used to make regeneration and test setup predictable.

do $$
begin
  if to_regclass('auth.users') is not null then
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password,
      email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
      created_at, updated_at
    )
    values (
      '00000000-0000-0000-0000-000000000000',
      '10000000-0000-4000-8000-000000000001',
      'authenticated', 'authenticated', 'demo-owner@exportready.local',
      crypt('exportready-demo-only', gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"]}',
      '{"display_name":"Demo Owner"}',
      now(), now()
    )
    on conflict (id) do update set
      email = excluded.email,
      updated_at = now();
  end;
end;
$$;

insert into public.organisations (id, organisation_id, name)
values (
  '20000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  'ExportReady Demo Organisation'
)
on conflict (id) do update set
  organisation_id = excluded.organisation_id,
  name = excluded.name,
  updated_at = now();

insert into public.profiles (
  organisation_id, user_id, role, display_name
)
values (
  '20000000-0000-4000-8000-000000000001',
  '10000000-0000-4000-8000-000000000001',
  'owner',
  'Demo Owner'
)
on conflict (user_id) do update set
  organisation_id = excluded.organisation_id,
  role = excluded.role,
  display_name = excluded.display_name,
  updated_at = now();

insert into public.shipments (
  id, organisation_id, shipment_reference, status, created_by
)
select
  ('30000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid,
  '20000000-0000-4000-8000-000000000001',
  'SYN-' || lpad(n::text, 3, '0'),
  'draft',
  '10000000-0000-4000-8000-000000000001'
from generate_series(1, 15) as n
on conflict (id) do update set
  shipment_reference = excluded.shipment_reference,
  status = excluded.status,
  updated_at = now();
