create extension if not exists pgcrypto;

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.organisations (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null unique references public.organisations(id) deferrable initially deferred,
  name text not null,
  is_public_sandbox boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.organisations add column if not exists is_public_sandbox boolean not null default false;

create table if not exists public.profiles (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  role text not null check (role in ('owner', 'documentation', 'viewer')),
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.organisation_access_requests (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  requested_at timestamptz not null default now(),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz
);
create unique index if not exists organisation_access_requests_pending_unique
  on public.organisation_access_requests(organisation_id, user_id)
  where status = 'pending';

create or replace function public.create_organisation_for_current_user(organisation_name text)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  new_organisation_id uuid := gen_random_uuid();
  cleaned_name text := nullif(trim(organisation_name), '');
begin
  if auth.uid() is null or coalesce(auth.role(), '') <> 'authenticated' then
    raise exception 'Sign in to create an organisation';
  end if;
  if cleaned_name is null then
    raise exception 'Organisation name is required';
  end if;
  if exists (select 1 from public.profiles where user_id = auth.uid()) then
    raise exception 'This user already belongs to an organisation';
  end if;

  insert into public.organisations (id, organisation_id, name)
  values (new_organisation_id, new_organisation_id, cleaned_name);
  insert into public.profiles (organisation_id, user_id, role, display_name)
  values (
    new_organisation_id,
    auth.uid(),
    'owner',
    nullif(trim(coalesce(auth.jwt() -> 'user_metadata' ->> 'display_name', '')), '')
  );
  return new_organisation_id;
end;
$$;
revoke all on function public.create_organisation_for_current_user(text) from public, anon;
grant execute on function public.create_organisation_for_current_user(text) to authenticated;

create or replace function public.current_organisation_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select p.organisation_id
  from public.profiles p
  where p.user_id = auth.uid();
$$;

revoke execute on function public.current_organisation_ids() from public;
grant execute on function public.current_organisation_ids() to authenticated;

create or replace function public.current_user_has_role(target_organisation_id uuid, allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.user_id = auth.uid()
      and p.organisation_id = target_organisation_id
      and p.role = any(allowed_roles)
  );
$$;

revoke execute on function public.current_user_has_role(uuid, text[]) from public;
grant execute on function public.current_user_has_role(uuid, text[]) to authenticated;

create or replace function public.request_organisation_access(target_organisation_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  request_id uuid;
begin
  if auth.uid() is null or coalesce(auth.role(), '') <> 'authenticated' then
    raise exception 'Sign in to request organisation access';
  end if;
  if exists (select 1 from public.profiles where user_id = auth.uid()) then
    raise exception 'This user already belongs to an organisation';
  end if;
  if not exists (
    select 1 from public.organisations
    where id = target_organisation_id and not is_public_sandbox
  ) then
    raise exception 'Organisation not found';
  end if;

  insert into public.organisation_access_requests (organisation_id, user_id)
  values (target_organisation_id, auth.uid())
  on conflict (organisation_id, user_id) where status = 'pending'
  do update set requested_at = now()
  returning id into request_id;

  return request_id;
end;
$$;
revoke all on function public.request_organisation_access(uuid) from public, anon;
grant execute on function public.request_organisation_access(uuid) to authenticated;

create or replace function public.review_organisation_access_request(
  request_id uuid,
  decision text,
  member_role text default 'documentation'
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  pending_request public.organisation_access_requests;
begin
  if auth.uid() is null or coalesce(auth.role(), '') <> 'authenticated' then
    raise exception 'Sign in to review access requests';
  end if;
  if decision not in ('approve', 'reject') then
    raise exception 'Invalid access request decision';
  end if;
  if decision = 'approve' and member_role not in ('documentation', 'viewer') then
    raise exception 'Approved members can be documentation or viewer roles';
  end if;

  select * into pending_request
  from public.organisation_access_requests
  where id = request_id and status = 'pending'
  for update;
  if not found then
    raise exception 'Pending access request not found';
  end if;
  if not public.current_user_has_role(pending_request.organisation_id, array['owner']) then
    raise exception 'Only an organisation owner can review access requests';
  end if;

  if decision = 'approve' then
    insert into public.profiles (organisation_id, user_id, role)
    values (pending_request.organisation_id, pending_request.user_id, member_role);
  end if;

  update public.organisation_access_requests
  set status = case when decision = 'approve' then 'approved' else 'rejected' end,
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = request_id;
end;
$$;
revoke all on function public.review_organisation_access_request(uuid, text, text) from public, anon;
grant execute on function public.review_organisation_access_request(uuid, text, text) to authenticated;

create table if not exists public.shipments (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  shipment_reference text,
  product_description text,
  quantity numeric,
  currency text,
  incoterm text,
  transport_mode text,
  status text not null default 'draft',
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.shipments add column if not exists product_description text;
alter table public.shipments add column if not exists quantity numeric;
alter table public.shipments add column if not exists currency text;
alter table public.shipments add column if not exists incoterm text;
alter table public.shipments add column if not exists transport_mode text;
alter table public.shipments drop constraint if exists shipments_quantity_positive;
alter table public.shipments add constraint shipments_quantity_positive
  check (quantity is null or quantity > 0);

create table if not exists public.shipment_parties (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  shipment_id uuid not null references public.shipments(id) on delete cascade,
  party_type text not null check (party_type in ('exporter', 'buyer', 'consignee', 'carrier', 'notifier')),
  legal_name text,
  address text,
  country text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  shipment_id uuid not null references public.shipments(id) on delete cascade,
  storage_path text not null,
  mime_type text not null default 'application/pdf' check (mime_type in ('application/pdf', 'image/jpeg', 'image/png')),
  doc_type text not null,
  version integer not null default 1,
  superseded boolean not null default false,
  page_count integer,
  sha256 text,
  processing_status text not null default 'queued' check (processing_status in ('queued', 'reading', 'ready', 'failed')),
  processing_error text,
  attempt_count integer not null default 0 check (attempt_count >= 0),
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organisation_id, sha256, doc_type)
);

alter table public.documents drop constraint if exists documents_processing_status_check;
update public.documents set processing_status = 'queued' where processing_status = 'uploaded';
alter table public.documents add constraint documents_processing_status_check
  check (processing_status in ('queued', 'reading', 'ready', 'failed'));
alter table public.documents add column if not exists attempt_count integer not null default 0;
alter table public.documents add column if not exists mime_type text not null default 'application/pdf';
alter table public.documents drop constraint if exists documents_mime_type_check;
alter table public.documents add constraint documents_mime_type_check
  check (mime_type in ('application/pdf', 'image/jpeg', 'image/png'));
alter table public.documents drop constraint if exists documents_attempt_count_nonnegative;
alter table public.documents add constraint documents_attempt_count_nonnegative check (attempt_count >= 0);

create or replace function public.create_document_version(
  p_organisation_id uuid,
  p_shipment_id uuid,
  p_previous_document_id uuid,
  p_storage_path text,
  p_sha256 text,
  p_mime_type text,
  p_created_by uuid
)
returns public.documents
language plpgsql
security definer
set search_path = public
as $$
declare
  previous_document public.documents;
  new_document public.documents;
begin
  if coalesce(auth.role(), '') <> 'service_role'
    and (auth.uid() is null
      or auth.uid() <> p_created_by
      or not public.current_user_has_role(p_organisation_id, array['owner', 'documentation'])) then
    raise exception 'User is not allowed to create a document version';
  end if;

  select * into previous_document
  from public.documents
  where id = p_previous_document_id
    and organisation_id = p_organisation_id
    and shipment_id = p_shipment_id
  for update;

  if not found or previous_document.superseded then
    raise exception 'Current document version not found';
  end if;

  update public.documents set superseded = true where id = previous_document.id;

  insert into public.documents (
    organisation_id, shipment_id, storage_path, doc_type, version,
    mime_type, superseded, sha256, processing_status, attempt_count, created_by
  )
  values (
    p_organisation_id, p_shipment_id, p_storage_path, previous_document.doc_type,
    previous_document.version + 1, p_mime_type, false, p_sha256, 'queued', 0, p_created_by
  )
  returning * into new_document;

  return new_document;
end;
$$;

revoke all on function public.create_document_version(uuid, uuid, uuid, text, text, text, uuid)
  from public, anon, authenticated;
grant execute on function public.create_document_version(uuid, uuid, uuid, text, text, text, uuid)
  to authenticated;
grant execute on function public.create_document_version(uuid, uuid, uuid, text, text, text, uuid)
  to service_role;

create table if not exists public.claims (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  shipment_id uuid not null references public.shipments(id) on delete cascade,
  document_id uuid not null references public.documents(id) on delete cascade,
  fact text not null,
  raw_text text,
  value jsonb,
  unit text,
  page integer,
  snippet text,
  confidence numeric(5,4),
  path text not null check (path in ('A', 'B', 'M')),
  model_id text,
  cache_hit boolean not null default false,
  single_reader boolean not null default false,
  status text not null default 'proposed' check (status in ('proposed', 'agreed', 'disputed', 'confirmed', 'corrected')),
  confirmed_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (document_id, fact, path)
);

create table if not exists public.check_runs (
  run_id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  shipment_id uuid not null references public.shipments(id) on delete cascade,
  status text not null check (status in ('running', 'completed', 'failed')),
  check_count integer not null default 0,
  issue_count integer not null default 0,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.checks (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  shipment_id uuid not null references public.shipments(id) on delete cascade,
  run_id uuid not null references public.check_runs(run_id) on delete cascade,
  claim_id uuid references public.claims(id) on delete set null,
  fact text not null,
  result text not null check (result in ('pass', 'fail', 'na', 'waived')),
  severity text not null check (severity in ('critical', 'warning', 'info')),
  rule_code text not null,
  explanation text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.checks add column if not exists run_id uuid;
do $$
declare
  legacy_run record;
  generated_run_id uuid;
begin
  for legacy_run in
    select distinct organisation_id, shipment_id
    from public.checks
    where run_id is null
  loop
    insert into public.check_runs (
      organisation_id, shipment_id, status, check_count, issue_count, completed_at
    )
    select legacy_run.organisation_id, legacy_run.shipment_id, 'completed', count(*), 0, now()
    from public.checks
    where organisation_id = legacy_run.organisation_id
      and shipment_id = legacy_run.shipment_id
    returning run_id into generated_run_id;

    update public.checks
    set run_id = generated_run_id
    where organisation_id = legacy_run.organisation_id
      and shipment_id = legacy_run.shipment_id
      and run_id is null;
  end loop;
end;
$$;
alter table public.checks alter column run_id set not null;
alter table public.checks drop constraint if exists checks_run_id_fkey;
alter table public.checks add constraint checks_run_id_fkey
  foreign key (run_id) references public.check_runs(run_id) on delete cascade;

create table if not exists public.issues (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  shipment_id uuid not null references public.shipments(id) on delete cascade,
  severity text not null check (severity in ('critical', 'warning', 'info')),
  status text not null default 'open' check (status in ('open', 'assigned', 'awaiting_reply', 'fixed', 'closed', 'waived')),
  suggested_fix_document text,
  explanation text,
  cache_hit boolean not null default false,
  owner uuid references auth.users(id),
  due_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  shipment_id uuid references public.shipments(id) on delete cascade,
  issue_id uuid references public.issues(id) on delete cascade,
  title text not null,
  status text not null default 'open' check (status in ('open', 'in_progress', 'done', 'cancelled')),
  assignee uuid references auth.users(id),
  due_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.approvals (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  shipment_id uuid not null references public.shipments(id) on delete cascade,
  approver uuid not null references auth.users(id),
  decision text not null check (decision in ('approved', 'rejected', 'pending')),
  comments text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_events (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.organisations(id) on delete cascade,
  shipment_id uuid references public.shipments(id) on delete cascade,
  actor uuid references auth.users(id),
  action text not null,
  entity text not null,
  entity_id uuid,
  before jsonb,
  after jsonb,
  cache_hit boolean,
  created_at timestamptz not null default now()
);

alter table public.claims add column if not exists cache_hit boolean not null default false;
alter table public.claims add column if not exists single_reader boolean not null default false;
alter table public.issues add column if not exists cache_hit boolean not null default false;
alter table public.audit_events add column if not exists cache_hit boolean;
alter table public.audit_events add column if not exists shipment_id uuid references public.shipments(id) on delete cascade;

update public.audit_events a
set shipment_id = a.entity_id
where a.shipment_id is null and a.entity = 'shipments';
update public.audit_events a set shipment_id = d.shipment_id
from public.documents d
where a.shipment_id is null and a.entity = 'documents' and a.entity_id = d.id;
update public.audit_events a set shipment_id = c.shipment_id
from public.claims c
where a.shipment_id is null and a.entity = 'claims' and a.entity_id = c.id;
update public.audit_events a set shipment_id = i.shipment_id
from public.issues i
where a.shipment_id is null and a.entity = 'issues' and a.entity_id = i.id;
update public.audit_events a set shipment_id = c.shipment_id
from public.checks c
where a.shipment_id is null and a.entity = 'checks' and a.entity_id = c.id;
update public.audit_events a set shipment_id = r.shipment_id
from public.check_runs r
where a.shipment_id is null and a.entity = 'check_runs' and a.entity_id = r.run_id;

create table if not exists public.ai_cache (
  id uuid primary key default gen_random_uuid(),
  file_sha256 text not null,
  kind text not null,
  model_id text not null,
  response jsonb not null,
  created_at timestamptz not null default now(),
  unique (file_sha256, kind, model_id)
);

create index if not exists idx_profiles_user_org on public.profiles(user_id, organisation_id);
create index if not exists idx_audit_events_shipment_created on public.audit_events(shipment_id, created_at desc);
create index if not exists idx_shipments_org on public.shipments(organisation_id);
create index if not exists idx_documents_shipment on public.documents(shipment_id);
create index if not exists idx_documents_sha256 on public.documents(sha256);
create index if not exists idx_claims_shipment_fact on public.claims(shipment_id, fact);
create index if not exists idx_checks_shipment on public.checks(shipment_id);
create index if not exists idx_checks_run on public.checks(run_id, rule_code);
create index if not exists idx_check_runs_shipment on public.check_runs(shipment_id, created_at desc);
create index if not exists idx_issues_shipment_status on public.issues(shipment_id, status);
create index if not exists idx_tasks_issue on public.tasks(issue_id);
create index if not exists idx_audit_events_org_created on public.audit_events(organisation_id, created_at desc);
create index if not exists idx_ai_cache_lookup on public.ai_cache(file_sha256, kind, model_id);

drop trigger if exists organisations_updated_at on public.organisations;
drop trigger if exists profiles_updated_at on public.profiles;
drop trigger if exists shipments_updated_at on public.shipments;
drop trigger if exists shipment_parties_updated_at on public.shipment_parties;
drop trigger if exists documents_updated_at on public.documents;
drop trigger if exists claims_updated_at on public.claims;
drop trigger if exists checks_updated_at on public.checks;
drop trigger if exists issues_updated_at on public.issues;
drop trigger if exists tasks_updated_at on public.tasks;
drop trigger if exists approvals_updated_at on public.approvals;

create trigger organisations_updated_at before update on public.organisations for each row execute function public.set_updated_at();
create trigger profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();
create trigger shipments_updated_at before update on public.shipments for each row execute function public.set_updated_at();
create trigger shipment_parties_updated_at before update on public.shipment_parties for each row execute function public.set_updated_at();
create trigger documents_updated_at before update on public.documents for each row execute function public.set_updated_at();
create trigger claims_updated_at before update on public.claims for each row execute function public.set_updated_at();
create trigger checks_updated_at before update on public.checks for each row execute function public.set_updated_at();
create trigger issues_updated_at before update on public.issues for each row execute function public.set_updated_at();
create trigger tasks_updated_at before update on public.tasks for each row execute function public.set_updated_at();
create trigger approvals_updated_at before update on public.approvals for each row execute function public.set_updated_at();

alter table public.organisations enable row level security;
alter table public.profiles enable row level security;
alter table public.organisation_access_requests enable row level security;
alter table public.shipments enable row level security;
alter table public.shipment_parties enable row level security;
alter table public.documents enable row level security;
alter table public.claims enable row level security;
alter table public.check_runs enable row level security;
alter table public.checks enable row level security;
alter table public.issues enable row level security;
alter table public.tasks enable row level security;
alter table public.approvals enable row level security;
alter table public.audit_events enable row level security;
alter table public.ai_cache enable row level security;

drop policy if exists organisations_select on public.organisations;
drop policy if exists organisations_update on public.organisations;
create policy organisations_select on public.organisations for select to authenticated
  using (id in (select organisation_id from public.current_organisation_ids() as org_ids(organisation_id)));
create policy organisations_update on public.organisations for update to authenticated
  using (public.current_user_has_role(id, array['owner']))
  with check (public.current_user_has_role(id, array['owner']));

drop policy if exists profiles_select on public.profiles;
drop policy if exists profiles_insert on public.profiles;
drop policy if exists profiles_update on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (user_id = auth.uid());

drop policy if exists organisation_access_requests_select on public.organisation_access_requests;
create policy organisation_access_requests_select on public.organisation_access_requests for select to authenticated
  using (
    user_id = auth.uid()
    or public.current_user_has_role(organisation_id, array['owner'])
  );

drop policy if exists shipments_all on public.shipments;
drop policy if exists shipment_parties_all on public.shipment_parties;
drop policy if exists documents_all on public.documents;
drop policy if exists claims_all on public.claims;
drop policy if exists check_runs_all on public.check_runs;
drop policy if exists checks_all on public.checks;
drop policy if exists issues_all on public.issues;
drop policy if exists tasks_all on public.tasks;
drop policy if exists approvals_all on public.approvals;
drop policy if exists shipments_select on public.shipments;
drop policy if exists shipment_parties_select on public.shipment_parties;
drop policy if exists documents_select on public.documents;
drop policy if exists claims_select on public.claims;
drop policy if exists check_runs_select on public.check_runs;
drop policy if exists checks_select on public.checks;
drop policy if exists issues_select on public.issues;
drop policy if exists tasks_select on public.tasks;
drop policy if exists approvals_select on public.approvals;
create policy shipments_select on public.shipments for select to authenticated
  using (organisation_id in (select organisation_id from public.current_organisation_ids() as org_ids(organisation_id)));
create policy shipments_write on public.shipments for all to authenticated
  using (public.current_user_has_role(organisation_id, array['owner', 'documentation']))
  with check (public.current_user_has_role(organisation_id, array['owner', 'documentation']));
create policy shipment_parties_select on public.shipment_parties for select to authenticated
  using (organisation_id in (select organisation_id from public.current_organisation_ids() as org_ids(organisation_id)));
create policy shipment_parties_write on public.shipment_parties for all to authenticated
  using (public.current_user_has_role(organisation_id, array['owner', 'documentation']))
  with check (public.current_user_has_role(organisation_id, array['owner', 'documentation']));
create policy documents_select on public.documents for select to authenticated
  using (organisation_id in (select organisation_id from public.current_organisation_ids() as org_ids(organisation_id)));
create policy documents_write on public.documents for all to authenticated
  using (public.current_user_has_role(organisation_id, array['owner', 'documentation']))
  with check (public.current_user_has_role(organisation_id, array['owner', 'documentation']));
create policy claims_select on public.claims for select to authenticated
  using (organisation_id in (select organisation_id from public.current_organisation_ids() as org_ids(organisation_id)));
create policy claims_write on public.claims for all to authenticated
  using (public.current_user_has_role(organisation_id, array['owner', 'documentation']))
  with check (public.current_user_has_role(organisation_id, array['owner', 'documentation']));
create policy check_runs_select on public.check_runs for select to authenticated
  using (organisation_id in (select organisation_id from public.current_organisation_ids() as org_ids(organisation_id)));
create policy check_runs_write on public.check_runs for all to authenticated
  using (public.current_user_has_role(organisation_id, array['owner', 'documentation']))
  with check (public.current_user_has_role(organisation_id, array['owner', 'documentation']));
create policy checks_select on public.checks for select to authenticated
  using (organisation_id in (select organisation_id from public.current_organisation_ids() as org_ids(organisation_id)));
create policy checks_write on public.checks for all to authenticated
  using (public.current_user_has_role(organisation_id, array['owner', 'documentation']))
  with check (public.current_user_has_role(organisation_id, array['owner', 'documentation']));
create policy issues_select on public.issues for select to authenticated
  using (organisation_id in (select organisation_id from public.current_organisation_ids() as org_ids(organisation_id)));
create policy issues_write on public.issues for all to authenticated
  using (public.current_user_has_role(organisation_id, array['owner', 'documentation']))
  with check (public.current_user_has_role(organisation_id, array['owner', 'documentation']));
create policy tasks_select on public.tasks for select to authenticated
  using (organisation_id in (select organisation_id from public.current_organisation_ids() as org_ids(organisation_id)));
create policy tasks_write on public.tasks for all to authenticated
  using (public.current_user_has_role(organisation_id, array['owner', 'documentation']))
  with check (public.current_user_has_role(organisation_id, array['owner', 'documentation']));
create policy approvals_select on public.approvals for select to authenticated
  using (organisation_id in (select organisation_id from public.current_organisation_ids() as org_ids(organisation_id)));
create policy approvals_write on public.approvals for all to authenticated
  using (public.current_user_has_role(organisation_id, array['owner']))
  with check (public.current_user_has_role(organisation_id, array['owner']));
drop policy if exists audit_select on public.audit_events;
drop policy if exists audit_insert on public.audit_events;
create policy audit_select on public.audit_events for select to authenticated
  using (organisation_id in (select organisation_id from public.current_organisation_ids()));
create policy audit_insert on public.audit_events for insert to authenticated
  with check (public.current_user_has_role(organisation_id, array['owner', 'documentation']));

drop policy if exists ai_cache_service_only on public.ai_cache;
create policy ai_cache_service_only on public.ai_cache for all to service_role
  using (true)
  with check (true);

-- SQL privileges permit table access; the policies above still restrict rows and writes.
grant usage on schema public to authenticated, service_role;
grant select on public.organisations, public.profiles, public.shipments,
  public.shipment_parties, public.documents, public.claims, public.check_runs,
  public.checks, public.issues, public.tasks, public.approvals, public.audit_events
  to authenticated;
grant select on public.organisation_access_requests to authenticated;
grant update on public.organisations to authenticated;
grant insert, update, delete on public.shipments, public.shipment_parties,
  public.documents, public.claims, public.check_runs, public.checks,
  public.issues, public.tasks, public.approvals to authenticated;
grant insert on public.audit_events to authenticated;
grant all privileges on all tables in schema public to service_role;

create or replace function public.prevent_audit_mutation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'audit_events is append-only';
end;
$$;

create or replace function public.set_audit_event_shipment_id()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.shipment_id is not null then
    return new;
  end if;

  if new.entity = 'shipments' then
    new.shipment_id := new.entity_id;
  elsif new.entity = 'documents' then
    select shipment_id into new.shipment_id from public.documents where id = new.entity_id;
  elsif new.entity = 'claims' then
    select shipment_id into new.shipment_id from public.claims where id = new.entity_id;
  elsif new.entity = 'issues' then
    select shipment_id into new.shipment_id from public.issues where id = new.entity_id;
  elsif new.entity = 'checks' then
    select shipment_id into new.shipment_id from public.checks where id = new.entity_id;
  elsif new.entity = 'check_runs' then
    select shipment_id into new.shipment_id from public.check_runs where run_id = new.entity_id;
  end if;

  return new;
end;
$$;

drop trigger if exists audit_events_set_shipment_id on public.audit_events;
drop trigger if exists audit_events_append_only_update on public.audit_events;
drop trigger if exists audit_events_append_only_delete on public.audit_events;
create trigger audit_events_set_shipment_id before insert on public.audit_events
  for each row execute function public.set_audit_event_shipment_id();
create trigger audit_events_append_only_update before update on public.audit_events for each row execute function public.prevent_audit_mutation();
create trigger audit_events_append_only_delete before delete on public.audit_events for each row execute function public.prevent_audit_mutation();

insert into storage.buckets (id, name, public)
values ('documents', 'documents', false)
on conflict (id) do update set public = excluded.public;

drop policy if exists documents_storage_select on storage.objects;
create policy documents_storage_select on storage.objects for select to authenticated
using (
  bucket_id = 'documents'
  and split_part(name, '/', 1) in (select organisation_id::text from public.current_organisation_ids() as org_ids(organisation_id))
);

drop policy if exists documents_storage_insert on storage.objects;
drop policy if exists documents_storage_update on storage.objects;
drop policy if exists documents_storage_delete on storage.objects;
create policy documents_storage_insert on storage.objects for insert to authenticated
with check (
  bucket_id = 'documents'
  and split_part(name, '/', 1) in (select organisation_id::text from public.current_organisation_ids() as org_ids(organisation_id))
  and public.current_user_has_role(split_part(name, '/', 1)::uuid, array['owner', 'documentation'])
);

create policy documents_storage_update on storage.objects for update to authenticated
using (
  bucket_id = 'documents'
  and split_part(name, '/', 1) in (select organisation_id::text from public.current_organisation_ids() as org_ids(organisation_id))
  and public.current_user_has_role(split_part(name, '/', 1)::uuid, array['owner', 'documentation'])
)
with check (
  bucket_id = 'documents'
  and split_part(name, '/', 1) in (select organisation_id::text from public.current_organisation_ids() as org_ids(organisation_id))
  and public.current_user_has_role(split_part(name, '/', 1)::uuid, array['owner', 'documentation'])
);

create policy documents_storage_delete on storage.objects for delete to authenticated
using (
  bucket_id = 'documents'
  and split_part(name, '/', 1) in (select organisation_id::text from public.current_organisation_ids() as org_ids(organisation_id))
  and public.current_user_has_role(split_part(name, '/', 1)::uuid, array['owner', 'documentation'])
);
