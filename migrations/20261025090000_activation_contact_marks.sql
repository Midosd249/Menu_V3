-- Server-side "contacted" marks for the platform activation inbox,
-- replacing the per-browser localStorage marker so follow-up state is
-- shared across devices/team. Additive only; the UI falls back to
-- localStorage until the owner applies this migration.
create table if not exists menu_v3.activation_contact_marks (
  target_user_id text primary key,
  contacted_by text not null,
  contacted_at timestamptz not null default now()
);

alter table menu_v3.activation_contact_marks enable row level security;
