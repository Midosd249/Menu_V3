-- Audit batch 3 (growth/security), additive only.
--
-- 1) marketing_funnel_events: first-party, privacy-respecting conversion
--    measurement for the marketing -> signup path. No personal data: the
--    only identifier is a SHA-256 hash of a random per-session id the
--    browser generates; event/page/source/lang/plan/theme are closed
--    enums enforced by CHECK constraints. No IP, user agent, email, or
--    free text is stored.
-- 2) is_sample flags on categories/products: the sample menu seeded into a
--    brand-new workspace is marked so the owner can delete/replace it in
--    one action and completion logic can tell it apart from real items.
--
-- Owner must apply this migration before funnel recording and sample-menu
-- seeding activate in production; until then both degrade silently
-- (best-effort) and nothing else is affected.
SET search_path = menu_v3, public;

CREATE TABLE IF NOT EXISTS menu_v3.marketing_funnel_events (
  id text PRIMARY KEY,
  event_type text NOT NULL CHECK (event_type IN (
    'page_view', 'cta_click', 'managed_quote_click', 'live_menu_click',
    'signup_view', 'signup_submitted', 'signup_completed', 'workspace_created'
  )),
  page text NOT NULL CHECK (page IN ('home', 'pricing', 'themes', 'login', 'onboarding')),
  source text CHECK (source IS NULL OR source IN (
    'header', 'hero_self', 'hero_managed', 'hero_demo', 'pricing_plan',
    'trust_managed', 'live_menu', 'themes', 'footer_cta', 'onboarding_managed'
  )),
  lang text CHECK (lang IS NULL OR lang IN ('ar', 'en')),
  plan_code text CHECK (plan_code IS NULL OR plan_code IN ('free', 'starter', 'pro')),
  theme_key text CHECK (theme_key IS NULL OR theme_key IN (
    'essential', 'editorial', 'noir', 'heritage', 'gallery'
  )),
  session_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS marketing_funnel_events_created_idx
  ON menu_v3.marketing_funnel_events (created_at DESC);
CREATE INDEX IF NOT EXISTS marketing_funnel_events_session_idx
  ON menu_v3.marketing_funnel_events (session_hash, event_type, created_at DESC);

-- Server-only table: RLS on with no client policies, like the other
-- hardened server-only tables (20260922080000).
ALTER TABLE menu_v3.marketing_funnel_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE menu_v3.marketing_funnel_events FROM anon, authenticated;

ALTER TABLE menu_v3.categories
  ADD COLUMN IF NOT EXISTS is_sample boolean NOT NULL DEFAULT false;
ALTER TABLE menu_v3.products
  ADD COLUMN IF NOT EXISTS is_sample boolean NOT NULL DEFAULT false;
