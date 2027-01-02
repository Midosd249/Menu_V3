set search_path to menu_v3, public;

-- Support polish (2027-01-02): admin push subscriptions, unseen badge,
-- and a simple two-way message thread between Menuun support and the
-- restaurant owner (admin reply appears in the client's Studio bell;
-- client can send a short reply back).
-- FILE ONLY: apply on the Menu_V3 Supabase project
-- ref ublxptcqefujkbeepylc ONLY. Never apply to Menuun_Site
-- (ref kphypflbkbcvgcaupxxm), the separate salon-services project.
-- Until applied, messages/admin-push degrade silently and nothing breaks.

-- Admin devices subscribe without a tenant (platform-level push).
alter table push_subscriptions alter column tenant_id drop not null;
create unique index if not exists push_subscriptions_admin_endpoint_idx
  on push_subscriptions (endpoint) where tenant_id is null;

-- Unseen support requests badge in platform admin.
alter table support_grants add column if not exists admin_seen_at timestamptz;

create table if not exists support_messages (
  id text primary key,
  grant_id text,
  tenant_id text not null,
  sender text not null check (sender in ('admin', 'client')),
  author_user_id text not null,
  body text not null check (char_length(body) between 1 and 1000),
  read_at timestamptz,
  created_at timestamptz not null default now()
);

alter table support_messages enable row level security;
revoke all on table support_messages from public, anon, authenticated;

create index if not exists support_messages_tenant_idx
  on support_messages (tenant_id, created_at desc);
create index if not exists support_messages_grant_idx
  on support_messages (grant_id, created_at desc);
create index if not exists support_messages_unread_idx
  on support_messages (tenant_id, sender) where read_at is null;
