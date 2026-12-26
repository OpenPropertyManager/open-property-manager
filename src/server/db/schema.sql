-- Everything lives in its own schema, so it is never exposed by a public API
-- such as Supabase's, and it can share a database with other software.
create schema if not exists property_manager;

create table if not exists property_manager.orgs (
  id text primary key,
  settings jsonb not null,
  seq integer not null default 100,
  rev bigint not null default 0,
  created_at timestamptz not null default now()
);

-- One row per home, renter, ticket and so on. The shape is defined in src/core/types.ts.
create table if not exists property_manager.records (
  org_id text not null references property_manager.orgs (id) on delete cascade,
  kind text not null check (kind in ('homes', 'residents', 'contractors', 'tickets', 'leases', 'invoices', 'bills', 'entries', 'requests', 'owners', 'statements', 'tasks', 'documents', 'templates', 'inspections', 'settlements')),
  id text not null,
  pos bigint not null,
  data jsonb not null,
  primary key (org_id, kind, id)
);

-- Older databases know fewer kinds.
alter table property_manager.records drop constraint if exists records_kind_check;
alter table property_manager.records add constraint records_kind_check
  check (kind in ('homes', 'residents', 'contractors', 'tickets', 'leases', 'invoices', 'bills', 'entries', 'requests', 'owners', 'statements', 'tasks', 'documents', 'templates', 'inspections', 'settlements'));

-- Uploaded documents and photos of inspections. Records only hold their id.
create table if not exists property_manager.files (
  org_id text not null references property_manager.orgs (id) on delete cascade,
  id text not null,
  mime text not null,
  bytes bytea not null,
  created_at timestamptz not null default now(),
  primary key (org_id, id)
);

-- Who did what. Never contains what people wrote.
create table if not exists property_manager.audit (
  id bigint generated always as identity primary key,
  org_id text not null references property_manager.orgs (id) on delete cascade,
  at timestamptz not null default now(),
  role text not null,
  person_id text not null,
  command text not null,
  target text
);
create index if not exists audit_org_at on property_manager.audit (org_id, at desc);

create table if not exists property_manager.members (
  user_id text primary key,
  org_id text not null references property_manager.orgs (id) on delete cascade,
  role text not null check (role in ('tenant', 'manager', 'contractor', 'owner')),
  person_id text not null,
  unique (org_id, role, person_id)
);

create table if not exists property_manager.invitations (
  token_hash text primary key,
  org_id text not null references property_manager.orgs (id) on delete cascade,
  role text not null check (role in ('tenant', 'manager', 'contractor', 'owner')),
  person_id text not null,
  email text,
  expires_at timestamptz not null,
  unique (org_id, role, person_id)
);

-- Email that still has to be sent. A row disappears once it is delivered.
create table if not exists property_manager.outbox (
  id bigint generated always as identity primary key,
  org_id text not null references property_manager.orgs (id) on delete cascade,
  role text not null check (role in ('tenant', 'manager', 'contractor', 'owner')),
  person_id text,
  notice jsonb not null,
  attempts integer not null default 0,
  alarms integer not null default 0,
  next_at timestamptz not null default now()
);
create index if not exists outbox_next_at on property_manager.outbox (next_at);

-- Older databases know fewer roles.
alter table property_manager.members drop constraint if exists members_role_check;
alter table property_manager.members add constraint members_role_check check (role in ('tenant', 'manager', 'contractor', 'owner'));
alter table property_manager.invitations drop constraint if exists invitations_role_check;
alter table property_manager.invitations add constraint invitations_role_check check (role in ('tenant', 'manager', 'contractor', 'owner'));
alter table property_manager.outbox drop constraint if exists outbox_role_check;
alter table property_manager.outbox add constraint outbox_role_check check (role in ('tenant', 'manager', 'contractor', 'owner'));

-- Requests run as this role. It can only see the organisation set in app.org,
-- also when a query forgets to ask for it.
do $$ begin
  if not exists (select from pg_roles where rolname = 'property_manager_app') then
    create role property_manager_app nologin;
  end if;
  if not pg_has_role(current_user, 'property_manager_app', 'member') or current_setting('server_version_num')::int >= 160000 then
    execute format('grant property_manager_app to %I', current_user);
  end if;
end $$;

grant usage on schema property_manager to property_manager_app;
grant select, update on property_manager.orgs to property_manager_app;
grant select, insert, update, delete on property_manager.records to property_manager_app;
grant select, insert, delete on property_manager.files to property_manager_app;
grant insert on property_manager.audit to property_manager_app;
grant insert on property_manager.outbox to property_manager_app;

alter table property_manager.orgs enable row level security;
alter table property_manager.records enable row level security;
alter table property_manager.files enable row level security;
alter table property_manager.audit enable row level security;
alter table property_manager.outbox enable row level security;
alter table property_manager.members enable row level security;
alter table property_manager.invitations enable row level security;

drop policy if exists own_org on property_manager.orgs;
create policy own_org on property_manager.orgs to property_manager_app
  using (id = current_setting('app.org', true)) with check (id = current_setting('app.org', true));
drop policy if exists own_org on property_manager.records;
create policy own_org on property_manager.records to property_manager_app
  using (org_id = current_setting('app.org', true)) with check (org_id = current_setting('app.org', true));
drop policy if exists own_org on property_manager.files;
create policy own_org on property_manager.files to property_manager_app
  using (org_id = current_setting('app.org', true)) with check (org_id = current_setting('app.org', true));
drop policy if exists own_org on property_manager.audit;
create policy own_org on property_manager.audit for insert to property_manager_app
  with check (org_id = current_setting('app.org', true));
drop policy if exists own_org on property_manager.outbox;
create policy own_org on property_manager.outbox for insert to property_manager_app
  with check (org_id = current_setting('app.org', true));
