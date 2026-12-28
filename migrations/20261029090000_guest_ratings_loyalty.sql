set search_path to menu_v3, public;

-- Guest ratings + loyalty stamps completion.
-- The R9 tables (guest_feedback, guest_loyalty_*) existed with read-only
-- aggregates but no writers. This migration adds only what the writers need:
-- owner toggles and database-level once-per-order guarantees.
-- Ratings default ON (guest-initiated, owner can disable in Studio settings).
-- Loyalty defaults OFF: stamps imply a reward expectation, so the owner must
-- opt in knowing redemption is manual/future (no automatic reward exists).

alter table tenants add column if not exists ratings_enabled boolean not null default true;
alter table tenants add column if not exists loyalty_enabled boolean not null default false;

-- One rating per order, enforced even under concurrent submissions.
create unique index if not exists guest_feedback_order_unique_idx
  on guest_feedback (order_id)
  where order_id is not null;

-- One loyalty ledger entry per order (the completion stamp). Manual/future
-- redemption entries carry a null order_id and are unaffected.
create unique index if not exists guest_loyalty_ledger_order_unique_idx
  on guest_loyalty_ledger (order_id)
  where order_id is not null;

-- Guest profile identity must be unique even when branch_id is null
-- (the original unique constraint treats null branches as distinct).
create unique index if not exists guest_profiles_tenant_branch_identity_unique_idx
  on guest_profiles (tenant_id, coalesce(branch_id, ''), identity_hash);

-- Real average/count aggregates for Studio.
create index if not exists guest_feedback_tenant_rating_idx
  on guest_feedback (tenant_id, created_at desc)
  where rating is not null;
