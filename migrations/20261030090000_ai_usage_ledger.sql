set search_path to menu_v3, public;

-- AI usage ledger + monthly plan quota (AI batches A+B, 2026-12-29).
--
-- FILE ONLY: apply manually on the Menu_V3 Supabase project
-- ref ublxptcqefujkbeepylc ONLY. Never apply to Menuun_Site
-- (ref kphypflbkbcvgcaupxxm), the separate salon-services project.
--
-- Until this migration is applied, the application degrades silently:
-- quota is unenforced and no usage rows are written, but every AI
-- feature keeps working exactly as before.
--
-- Monthly credit allowances (code defaults in ai-guardrails.ts,
-- env-overridable): free 5,000 / starter (growth) 30,000 /
-- pro 100,000 credits. One credit ≈ one small structured call;
-- document extraction costs 25, menu QA / import chunks 5.
-- No prompt or response content is stored — sizes and metadata only.

create table if not exists ai_usage_monthly (
  tenant_id uuid not null,
  period_start date not null,
  plan_code text not null default 'free'
    check (plan_code in ('free', 'starter', 'pro')),
  credits_used integer not null default 0 check (credits_used >= 0),
  request_count integer not null default 0 check (request_count >= 0),
  updated_at timestamptz not null default now(),
  primary key (tenant_id, period_start)
);

alter table ai_usage_monthly enable row level security;

create index if not exists ai_usage_monthly_period_idx
  on ai_usage_monthly (period_start);

revoke all on table ai_usage_monthly from public, anon, authenticated;

create table if not exists ai_usage_events (
  id bigint generated always as identity primary key,
  tenant_id uuid not null,
  user_id text not null,
  operation text not null,
  plan_code text not null default 'free',
  credits integer not null default 0 check (credits >= 0),
  status text not null
    check (status in ('success', 'provider_failure', 'invalid_output', 'quota_exhausted', 'rate_limited')),
  provider text,
  model text,
  prompt_chars integer not null default 0 check (prompt_chars >= 0),
  output_chars integer not null default 0 check (output_chars >= 0),
  latency_ms integer not null default 0 check (latency_ms >= 0),
  prompt_version text not null default '',
  created_at timestamptz not null default now()
);

alter table ai_usage_events enable row level security;

create index if not exists ai_usage_events_tenant_created_idx
  on ai_usage_events (tenant_id, created_at desc);

create index if not exists ai_usage_events_operation_created_idx
  on ai_usage_events (operation, created_at desc);

revoke all on table ai_usage_events from public, anon, authenticated;
