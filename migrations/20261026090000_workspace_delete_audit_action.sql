-- Platform workspace deletion audit action.
-- Additive only: widens the audit action CHECK so workspace deletions are
-- recorded in the existing platform_admin_subscription_audit ledger.
-- The audit row's tenant_id is ON DELETE SET NULL, so the record survives
-- the workspace it describes; details live in before_state.
-- Owner must apply this migration before workspace deletion can succeed;
-- until then the delete transaction fails safely and nothing is removed.
SET search_path = menu_v3, public;

ALTER TABLE menu_v3.platform_admin_subscription_audit
  DROP CONSTRAINT IF EXISTS platform_admin_subscription_audit_action_check;

ALTER TABLE menu_v3.platform_admin_subscription_audit
  ADD CONSTRAINT platform_admin_subscription_audit_action_check
  CHECK (action IN (
    'plan_changed',
    'trial_extended',
    'trial_ended',
    'billing_interval_changed',
    'subscription_status_changed',
    'account_frozen',
    'account_unfrozen',
    'workspace_deleted'
  ));
