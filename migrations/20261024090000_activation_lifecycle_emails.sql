-- Activation phase 3: lifecycle emails + WhatsApp consent.
--
-- Additive only. NOT applied to production by this change; apply through the
-- normal guarded migration flow before enabling the lifecycle cron.
-- Server-only table: RLS enabled with no client policies and no grants to
-- anon/authenticated, matching the existing server-only hardening pattern.
set search_path to menu_v3, public;

create table if not exists menu_v3.lifecycle_email_sends (
  id uuid primary key default gen_random_uuid(),
  user_id text not null references menu_v3."user"("id") on delete cascade,
  tenant_id text not null references menu_v3.tenants(id) on delete cascade,
  kind text not null check (kind in ('welcome', 'unpublished_reminder', 'trial_ending')),
  sent_at timestamptz not null default now(),
  unique (user_id, kind)
);

create index if not exists lifecycle_email_sends_tenant_idx
  on menu_v3.lifecycle_email_sends (tenant_id);

alter table menu_v3.lifecycle_email_sends enable row level security;
revoke all on table menu_v3.lifecycle_email_sends from anon, authenticated;

-- Explicit WhatsApp follow-up consent captured at onboarding (null = no consent).
alter table menu_v3."user"
  add column if not exists "whatsappConsentAt" timestamptz;

-- Lifecycle-email opt-out set through the signed unsubscribe link.
alter table menu_v3."user"
  add column if not exists "lifecycleEmailsOptedOutAt" timestamptz;
