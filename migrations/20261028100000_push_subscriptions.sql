-- Batch D (Web Push, 2026-12-27): real order notifications with no
-- intermediary provider — VAPID + service worker straight to the
-- browsers' push services.
--
-- Activation (owner, one step): generate a VAPID key pair once
-- (`npx web-push generate-vapid-keys`), set VAPID_PUBLIC_KEY /
-- VAPID_PRIVATE_KEY (optional VAPID_SUBJECT) in the server env, and
-- apply this migration. Until BOTH are done, push degrades silently:
-- order creation and Studio are unaffected and the bell panel shows
-- «غير مفعّل على الخادم بعد». Rotating VAPID keys invalidates all
-- existing subscriptions — a rare, deliberate operation.
--
-- endpoint is a secret capability: server-only table (RLS on, no client
-- policies, like the other hardened server-only tables), never logged
-- and never returned to any client. Membership (owner/admin) is
-- re-checked server-side at subscribe time and on every send, so
-- user_id deliberately has no FK to the auth user table — the send-time
-- membership check is the guard, and a removed member's row simply
-- stops receiving anything.
SET search_path = menu_v3, public;

CREATE TABLE IF NOT EXISTS menu_v3.push_subscriptions (
  id text PRIMARY KEY,
  tenant_id text NOT NULL REFERENCES menu_v3.tenants(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  endpoint text NOT NULL,
  p256dh text NOT NULL,
  auth text NOT NULL,
  platform text,
  failure_count integer NOT NULL DEFAULT 0,
  disabled_at timestamptz,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  last_test_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, endpoint)
);

CREATE INDEX IF NOT EXISTS push_subscriptions_tenant_active_idx
  ON menu_v3.push_subscriptions (tenant_id)
  WHERE disabled_at IS NULL;

ALTER TABLE menu_v3.push_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE menu_v3.push_subscriptions FROM anon, authenticated;
