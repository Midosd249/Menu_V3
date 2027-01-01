set search_path to menu_v3, public;

-- «اطلب مساعدة Menuun» for restaurants (2027-01-02).
-- FILE ONLY: apply manually on the Menu_V3 Supabase project
-- ref ublxptcqefujkbeepylc ONLY. Never apply to Menuun_Site
-- (ref kphypflbkbcvgcaupxxm), the separate salon-services project.
-- Until applied, the support button is hidden and nothing breaks.
-- Purpose: full managed menu setup after complete client information,
-- fixes, training, complaints. No client password is ever involved;
-- access is a signed, expiring, revocable grant under the platform
-- admin's own identity, with a client-visible audit log.

create table if not exists support_grants (
  id text primary key,
  tenant_id text not null,
  requested_by text not null,
  reason text not null check (reason in ('managed_setup', 'fix', 'training', 'complaint', 'other')),
  message text not null default '',
  mode text not null check (mode in ('view', 'edit')),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  entered_at timestamptz,
  reminded_at timestamptz,
  created_at timestamptz not null default now()
);

alter table support_grants enable row level security;
revoke all on table support_grants from public, anon, authenticated;

create index if not exists support_grants_tenant_idx
  on support_grants (tenant_id, created_at desc);
create index if not exists support_grants_active_idx
  on support_grants (expires_at) where revoked_at is null;

create table if not exists support_audit (
  id text primary key,
  grant_id text not null,
  tenant_id text not null,
  actor_user_id text not null,
  label text not null,
  created_at timestamptz not null default now()
);

alter table support_audit enable row level security;
revoke all on table support_audit from public, anon, authenticated;

create index if not exists support_audit_grant_idx
  on support_audit (grant_id, created_at desc);

