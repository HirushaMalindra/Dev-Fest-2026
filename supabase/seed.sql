-- Local starter seed. It creates an owner and three shipments without documents or claims.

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
      'authenticated', 'authenticated', 'local-owner@exportready.local',
      crypt('exportready-local-only', gen_salt('bf')),
      now(),
      '{"provider":"email","providers":["email"]}',
      '{"display_name":"Local Owner"}',
      now(), now()
    )
    on conflict (id) do update set
      email = excluded.email,
      updated_at = now();

    insert into auth.identities (
      provider_id, user_id, identity_data, provider,
      last_sign_in_at, created_at, updated_at
    )
    values (
      '10000000-0000-4000-8000-000000000001',
      '10000000-0000-4000-8000-000000000001',
      '{"sub":"10000000-0000-4000-8000-000000000001","email":"local-owner@exportready.local","email_verified":true,"phone_verified":false}',
      'email',
      now(), now(), now()
    )
    on conflict (provider_id, provider) do update set
      identity_data = excluded.identity_data,
      updated_at = now();
  end if;
end;
$$;

insert into public.organisations (id, organisation_id, name)
values (
  '20000000-0000-4000-8000-000000000001',
  '20000000-0000-4000-8000-000000000001',
  'ExportReady Local Organisation'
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
  'Local Owner'
)
on conflict (user_id) do update set
  organisation_id = excluded.organisation_id,
  role = excluded.role,
  display_name = excluded.display_name,
  updated_at = now();

insert into public.shipments (
  id, organisation_id, product_description, quantity, created_by
)
values
  (
    '40000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000001',
    'Ceylon black tea',
    500,
    '10000000-0000-4000-8000-000000000001'
  ),
  (
    '40000000-0000-4000-8000-000000000002',
    '20000000-0000-4000-8000-000000000001',
    'Ceylon green tea',
    750,
    '10000000-0000-4000-8000-000000000001'
  ),
  (
    '40000000-0000-4000-8000-000000000003',
    '20000000-0000-4000-8000-000000000001',
    'Ceylon tea assortment',
    1000,
    '10000000-0000-4000-8000-000000000001'
  )
on conflict (id) do update set
  product_description = excluded.product_description,
  quantity = excluded.quantity,
  updated_at = now();

with starter_parties (
  shipment_id, party_type, legal_name, address
) as (
  values
    ('40000000-0000-4000-8000-000000000001'::uuid, 'buyer', 'Example Buyer 001', null::text),
    ('40000000-0000-4000-8000-000000000001'::uuid, 'consignee', null::text, 'Hamburg, Germany'),
    ('40000000-0000-4000-8000-000000000002'::uuid, 'buyer', 'Example Buyer 002', null::text),
    ('40000000-0000-4000-8000-000000000002'::uuid, 'consignee', null::text, 'Rotterdam, Netherlands'),
    ('40000000-0000-4000-8000-000000000003'::uuid, 'buyer', 'Example Buyer 003', null::text),
    ('40000000-0000-4000-8000-000000000003'::uuid, 'consignee', null::text, 'London, United Kingdom')
)
insert into public.shipment_parties (
  organisation_id, shipment_id, party_type, legal_name, address
)
select
  '20000000-0000-4000-8000-000000000001',
  starter_parties.shipment_id,
  starter_parties.party_type,
  starter_parties.legal_name,
  starter_parties.address
from starter_parties
where not exists (
  select 1
  from public.shipment_parties existing
  where existing.shipment_id = starter_parties.shipment_id
    and existing.party_type = starter_parties.party_type
);
