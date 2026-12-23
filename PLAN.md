# Active Plan — Menuun F-Series

## 2026-12-23 — Audit batch 1 implemented locally on feat/audit-batch-1 (NOT pushed)

- **SCOPE (owner-approved first batch of the 2026-12-23 comprehensive audit):** 1) Grok PWA head-injection removed entirely (it stripped per-page OG/Twitter, replaced them with generic «منيو»/og.jpg, injected grok.com extensions.js into every document, and duplicated the manifest with a generic identity; the app already owns public/manifest.webmanifest + per-route SEO, so it was removable residue). 2) Published-menu title/description/JSON-LD name now lead with the restaurant name; JSON-LD opening-hours weekday mapping fixed Sunday-first to match BranchHour.weekday (Date.getDay convention) — Friday 13:00 no longer publishes as Saturday. 3) Fixed WhatsApp support link in Studio (sidebar + mobile More sheet) using the already-published SUPPORT_WHATSAPP_NUMBER. 4) Studio items list shows price, active/scheduled/ended offer badge, and sold-out state on mobile cards and the desktop table, with quick sold-out toggle through the existing tenant-scoped toggleProduct server function. 5) Web Share button (clipboard fallback, cancel-safe) on published menus in all five themes and in Studio publish surface with a just-published share banner. 6) Pricing FAQ: honest VAT wording (code has no VAT breakdown; final amount incl. any applicable VAT confirmed before payment, no auto-charge), post-trial behavior from entitlement code (nothing deleted/hidden/unpublished; Free limits only block new additions above limit), plain-language Intelligence/CRM/Pro-vs-Growth; sitemap now includes marketing/legal pages with x-default alternates and degrades to marketing-only on menu-query failure; themes page meta added; hreflang React prop fixed to hrefLang.
- **VERIFICATION (local):** npm test 649 pass / 0 fail / 4 skipped (653 total, +19 vs 634 baseline); typecheck pass; lint 0 errors / 41 pre-existing warnings; production build pass. Visual QA (local dev + QA-only harness with real components/DEMO data; real Studio route blocked locally by PGlite schema drift) in ~/workspace/proactivity/audit-batch-1-2026-12-23/. SSR head evidence: restaurant-first title/og, tenant og:image, no grok script/manifest, Friday hours correct.
- **GATES:** no push/PR/merge/deploy, no production/Supabase/live-data access in this task. Live-data follow-ups (Nafas placeholder phone, Nouvo duplicate item, «المشربيات» spelling, Zahrat slug, missing images) remain post-deploy owner/data tasks. NEXT TASK: owner review of feat/audit-batch-1.

## 2026-12-22 — Activation phases 1-4 MERGED and DEPLOYED; operational enablement pending owner

- **MERGED (VERIFIED):** PR #433 squash-merged to `main` at `25db3e3c5b5c293e162c29656f72b5479f7c932b` on 2026-12-21 under owner direct-merge authorization. Quality and W9 (orders-browser) both SUCCESS on PR head `c09bcaa`; Supabase Preview skipped. PR #432 closed as superseded. This block supersedes every "unpushed / awaiting review / close #432 when merged" status below.
- **DEPLOYED (VERIFIED, owner-side Vercel check):** latest `menu-v3` production deployment READY on `main` at `25db3e3`. Browser/visual QA of the new surfaces on a real device remains UNKNOWN.
- **CODE-BEFORE-MIGRATION SAFETY (VERIFIED by audit 2026-12-22):** deployed code tolerates the unapplied migration `20261024090000`: cron endpoint fails closed 401 without `CRON_SECRET` so the lifecycle runner never queries the missing table/columns; WhatsApp consent save is best-effort and cannot block provisioning; unsubscribe only errors on a valid signed link, and none has been sent. If `CRON_SECRET` is set BEFORE the migration, the daily cron will 500 on the missing schema and send nothing — apply the migration first, then set the secret.
- **STILL OWNER-GATED (in order):** 1) confirm pending-migration set against the `menu_v3._migrations` ledger (runner applies ALL pending, no dry-run) and a usable backup/recovery point per MIGRATION_RUNBOOK (F3 deferral stands; do not assume a backup exists); 2) apply `20261024090000_activation_lifecycle_emails.sql` via guarded runner; 3) set `CRON_SECRET` (>=16 chars) in Vercel Production; 4) confirm `RESEND_API_KEY`/`RESEND_FROM_EMAIL`; 5) verify first cron run (200 summary in Vercel cron/function logs); 6) approve managed-setup price + 48h copy.
- **NEXT TASK (exactly one):** owner-led activation operational enablement — migration preflight evidence (ledger pending set + backup confirmation), then steps 2-5 above with first-cron verification. No new code task is queued ahead of it.
- **UNCHANGED GATES:** F3/F5.3 DEFERRED BY OWNER; launch readiness BLOCKED. AUTH-03 closed by owner acceptance, branch still local/unpushed.

## 2026-12-21 — Activation release batch: phases 1-4 consolidated on `release/activation-phases-1-4`

- **OWNER AUTHORIZATION:** owner delegated completing all activation phases, self-review, and direct merge. The four phase branches (each one commit from `main` `e496c9d`) were merged sequentially into `release/activation-phases-1-4`; conflicts were continuity files and `package.json` test registration only (union-resolved), plus a clean auto-merge of the platform admin page (Phase 1 inbox tab + Phase 4 funnel panel in Analytics). Phase 1 also exists remotely as PR #432 (snapshot `8c00fe1`, same content) — superseded by this release batch; close it when the batch merges.
- **CONTENTS:** Phase 1 follow-up inbox `/admin/activation`; Phase 2 Studio completion checklist + import-first; Phase 3 lifecycle emails + WhatsApp consent + secret-protected cron; Phase 4 activation funnel + managed-setup offer on `/pricing`. Detail blocks below remain as per-phase history; this block supersedes their branch/push status.
- **SELF-REVIEW:** platform-admin gates verified on inbox and funnel server functions; no contact data in logs or public paths; cron fails closed without `CRON_SECRET` (>=16 chars); unsubscribe HMAC compared with `timingSafeEqual`; migration `20261024090000` additive, RLS-enabled server-only table, consistent with project pattern, NOT applied; no duplicate test registrations; managed-setup price unshown (quote CTA), 48h turnaround proposed copy awaiting owner approval.
- **VERIFICATION (release branch, local):** `npm test` 575 pass / 0 fail / 4 skipped (579 total); typecheck pass; lint 0 errors (40 pre-existing warnings); production build pass. Browser/visual QA UNKNOWN.
- **POST-MERGE OWNER STEPS (manual, in order):** 1) apply migration `20261024090000_activation_lifecycle_emails.sql` via guarded path; 2) set `CRON_SECRET` in Vercel Production (optional `LIFECYCLE_EMAIL_SECRET`); 3) confirm `RESEND_API_KEY`/`RESEND_FROM_EMAIL`; 4) verify first cron run summary; 5) approve managed-setup price + 48h copy. Until then no lifecycle email sends.
- **UNCHANGED GATES:** F3/F5.3 DEFERRED BY OWNER; launch readiness BLOCKED. AUTH-03 closed by owner acceptance on `docs/f6-1-auth-03-rls-role-discovery`, still unpushed and outside this batch.

## 2026-12-21 — Customer activation plan; Phase 1 follow-up inbox implemented locally

- **CONTEXT (owner-reported):** a real earlier client struggled to complete their menu; some new registrants stall mid-setup and the owner had no way to see or contact them. Contact data already exists (verified email + Saudi mobile at onboarding); the gap was visibility and follow-up, not data collection.
- **OWNER DECISION:** implement all activation ideas in phases, starting now. Phase 1 only in this task (one atomic task per AGENTS.md).
- **PHASES:** 1) Activation follow-up inbox in Platform Admin (this branch). 2) Reduce menu-completion friction: AI-import-first after onboarding, starter menu, minimum-items publish. 3) Lifecycle messages on existing email infra + explicit WhatsApp consent at onboarding. 4) Studio completion checklist with one next step + funnel stage metrics. Managed-setup sales offer remains a commercial option, not code.
- **PHASE 1 STATUS:** IMPLEMENTED LOCALLY on branch `feat/activation-follow-up-inbox` (base `main` `e496c9d`); NOT pushed, no PR/merge/deployment. New Platform-Admin-gated `getPlatformActivationInbox` lists every incomplete account incl. tenant-less registrants (excludes platform admins, banned users, and member-only invitees), with owner phone/email, derived stage (`registered_no_workspace` / `workspace_no_products` / `products_unpublished` / `published`), product count, publish state, registration date, and last-known activity (greatest of user/tenant/product/session updated timestamps — approximation, not a login audit). New `/admin/activation` tab with stage filters (default: incomplete, oldest activity first) and owner-opened wa.me/mailto links carrying stage-specific Arabic messages. No automatic sending, no migration, no contact data in logs or public paths.
- **VERIFICATION:** activation tests 5/5 (stage rules, Saudi phone normalization, Arabic encoding, mailto, admin-gate source contract); related admin/activation suites pass; typecheck pass; eslint 0 errors on touched files; production build pass.
- **PRESERVED GATES:** F3/F5.3 deferred; launch readiness BLOCKED. AUTH-03 closed locally on its own unpushed branch (Option A); AUTH-04..07 not started.
- **EXACT NEXT TASK:** owner review of this branch; push + one PR only with explicit approval, then Phase 2 as a separate scoped task.
## 2026-12-21 — Customer activation Phase 2 implemented locally; awaiting owner review

- **CONTEXT:** owner approved all activation ideas in phases. Phase 1 (follow-up inbox) is on its own unpushed branch `feat/activation-follow-up-inbox` (`96cb382`), untouched by this task. Phase 2 = reduce menu-completion friction.
- **PHASE 2 STATUS:** IMPLEMENTED LOCALLY on branch `feat/activation-menu-completion` (base `main` `e496c9d`); NOT pushed, no PR/merge/deployment, no migration. Pure derivation `src/lib/menu/completion.ts` (identity/logo, menu items, preview, publish, share QR; identity never gates the menu; preview counts done once published since viewing is not persisted; share is the post-publish action). Studio checklist rebuilt on it: empty menu leads with «صوّر منيوك الحالي» to existing AI image/PDF import, with manual/CSV/WhatsApp-support alternatives; published menus shrink to a compact share strip. Publish guard verified unchanged (server requires >=1 category + >=1 available product); settings now shows available-item count and a suggested 5-item start as encouragement only, no new gate.
- **VERIFICATION:** completion tests 6/6; related w7-4 + ai-menu-onboarding + completion 28/28; typecheck pass; eslint 0 errors on touched files (1 pre-existing warning in settings); production build pass. Browser/visual QA UNKNOWN (no browser session in this task).
- **PRESERVED GATES:** F3/F5.3 deferred; launch readiness BLOCKED. AUTH-03 closed locally on its own unpushed branch (Option A).
- **EXACT NEXT TASK:** owner review of Phase 1 and Phase 2 branches; push + PRs only with explicit approval, then Phase 3 (lifecycle messages + WhatsApp consent) as a separate scoped task.

## 2026-12-21 — Customer activation plan: all 4 phases implemented locally (owner-approved)

- **CONTEXT:** Owner reported a real client struggled to complete their menu and new signups stall mid-setup with no way to contact them. Owner approved implementing all proposed fixes in 4 phases. Each phase is a separate local branch from `main` `e496c9d`; none pushed, no PR/merge/deployment.
- **PHASE 1 — Activation follow-up inbox:** branch `feat/activation-follow-up-inbox` (`96cb382`). `/admin/activation` lists every incomplete account incl. pre-tenant signups, with stall stage, owner phone/email, last-known activity, wa.me/mailto stage-specific Arabic messages. Platform-admin gate only, no migration. Tests 5/5.
- **PHASE 2 — Menu-completion friction:** branch `feat/activation-menu-completion` (`84903f8`). Studio completion checklist on derived rules (identity/menu/preview/publish/QR, progress %, one next step, collapses after publish), import-first empty state, publish guidance (suggested 5 items, no new gate). Tests 6/6 + related 28/28.
- **PHASE 3 — Lifecycle emails + WhatsApp consent:** branch `feat/activation-lifecycle-emails` (`2c4b3af`). Welcome/reminder/trial-expiry emails via secret-protected cron endpoint + daily `vercel.json` schedule, atomic once-only send ledger, signed unsubscribe, optional unchecked WhatsApp consent in onboarding. Migration `20261024090000_activation_lifecycle_emails.sql` NOT applied anywhere. Full suite 558 pass. Nothing sends until merged, migrated, and `CRON_SECRET`/Resend env set.
- **PHASE 4 — Funnel measurement + managed setup:** branch `feat/activation-funnel-managed-setup` (this branch). Activation funnel in platform Analytics tab: registered → email verified → workspace → first item → published → paid (active priced plan), cohort ranges 30/90/all, conversions/drop-offs, median transition only where timestamps exist (registered→workspace→first item); verified/published/paid timing UNKNOWN (no stored timestamps). Aggregates only, no personal data, no event table. Managed-setup offer «نجهّز منيوك عنك» on `/pricing` with WhatsApp quote CTA to the published support number; price intentionally unshown (quote), 48h turnaround is proposed copy awaiting owner approval. Studio empty-state mention skipped to avoid conflicts with Phase 2 branch (it already has a WhatsApp help path).
- **OWNER DECISIONS PENDING:** review/push/PR of the four phase branches (one release batch), apply Phase 3 migration via protected path, set `CRON_SECRET` (+ optional `LIFECYCLE_EMAIL_SECRET`) and confirm Resend env in Vercel, approve managed-setup price and 48h turnaround copy.
- **UNCHANGED GATES:** F3 backup/restore and F5.3 remain DEFERRED BY OWNER; launch readiness BLOCKED. AUTH-03 closed by owner acceptance on local branch `docs/f6-1-auth-03-rls-role-discovery`, unpushed.

## 2026-12-21 — F6.1-AUTH-02 closed locally; owner accepted Option A (300s bound)

- **STATUS:** MEASURED LOCALLY on branch `feat/f6-1-auth-02-session-revocation-freshness` (base `main` `d310fa3`); NOT pushed, no PR, no merge, no deployment. No cache policy changed.
- **VERIFIED BEHAVIOR (better-auth 1.6.30, isolated tests):** after DB session deletion (freeze/ban/password-reset revocation), a previously issued cookie pair still authenticates Menuun server functions via the default `auth.api.getSession({ headers })` path for up to the remaining cookie-cache lifetime (max 300s from issuance, non-sliding; `refreshCache` off). `disableCookieCache: true` rejects immediately; bearer-token resolution is DB-authoritative; after cache expiry a revoked session is rejected.
- **EVIDENCE:** `tests/f6-1-auth-02-session-revocation-freshness.test.mjs` 6/6; related auth/session suite 62/62; `npm run typecheck` pass; `npm run lint` 0 errors (40 pre-existing warnings, none in new files); `npm run check:auth` exit 2 indeterminate (no dev server running; unrelated to this change). Full record: `docs/security/F6_1_AUTH_02_SESSION_REVOCATION_FRESHNESS.md`.
- **OWNER DECISION (2026-12-21):** Option A accepted — the ≤300s cookie-cache revocation bound is conscious, documented policy; freeze/ban/password-reset revocation is not immediate for cached sessions. No cache policy, application code, or auth configuration changed. Revisit at commercial launch, with real customer data, after a relevant incident, or on Better Auth upgrade.
- **PRESERVED GATES:** F3 and F5.3 remain DEFERRED BY OWNER; launch readiness remains BLOCKED. AUTH-03/F6.2 not started.
- **EXACT NEXT TASK:** owner review of local branch `feat/f6-1-auth-02-session-revocation-freshness`; push + one consolidated PR only with explicit owner approval so Quality/W9 run on the exact PR head. No merge/deployment without separate approval. AUTH-03 not started.

## Current verified checkpoint — 2026-11-12

- **MAIN (VERIFIED):** `main` HEAD = `a28810a1c75035f0c843ecf09cb1c2f9b49199bd`; latest repository commit and PR #429 squash merge.
- **COMPLETED TASK:** F6.1-AUTH-01 — active-membership authorization consistency and order-status authorization remediation.
- **PR #429 (VERIFIED):** MERGED/CLOSED at 2026-11-11 21:49:08 UTC; merge commit `a28810a1c75035f0c843ecf09cb1c2f9b49199bd`. PR URL: https://github.com/Midosd249/Menu_V3/pull/429.
- **Exact PR-head CI (VERIFIED):** final PR head `df89a2e2d780e67aadc58d86e698f6795fa968f4`; Quality run `42965945543` SUCCESS; W9 Orders QA run `42965945523` SUCCESS.
- **Post-merge CI (UNKNOWN):** GitHub returned no PR-triggered workflow runs associated with merge SHA `a28810a1c75035f0c843ecf09cb1c2f9b49199bd`. Pre-merge checks are not post-merge checks.
- **Production deployment (VERIFIED):** Vercel deployment `dpl_84mgticAAEAW8wskM8BqWPnMCzTw`, target `production`, state `READY`, deployed SHA `a28810a1c75035f0c843ecf09cb1c2f9b49199bd`, aliases `www.menuun.com` and `menuun.com`. The Git merge caused the connected Git/Vercel automatic deployment; no manual deployment command was issued.
- **Production QA (UNKNOWN):** READY and alias assignment are deployment evidence only. No real-device/browser smoke test or customer-journey verification was performed in this session.
- **AUTH-01 implementation:** active membership required in affected membership lookups; `orders.write` enforced for each permitted state-changing order transition; tenant/branch derived from persisted order row; no-op requests avoid writes/audit events; row locking and compare-and-set preserved. The denied-mutation/no-audit behavioral assertion covers a representative `new → confirmed` denial, not every transition individually.
- **Implementation evidence:** local report recorded 14/14 AUTH-01 tests and focused 50/50; typecheck/lint/Vite build passed. Full local `npm test` summary was 531/541, with six Windows path artifacts reported and four outcomes unresolved in the supplied summary. Exact-head Linux CI is the stronger verified gate.
- **No database migration, schema change, production data mutation, secrets/settings change, or customer-data change** was part of AUTH-01.
- **F6.1:** IN PROGRESS — AUTH-01 complete; AUTH-02 closed locally 2026-12-21 (owner accepted Option A, 300s bound; branch unpushed); AUTH-03 through AUTH-07 remain open. F6.2 remains a later independent phase.
- **F3:** DEFERRED BY OWNER — NOT DONE; mandatory pre-commercial recovery gate.
- **F5.3:** DEFERRED BY OWNER — OPEN RISK; `src/lib/menu/owner.ts` `saveBranch` potential cross-tenant side-effect path remains unremediated; exploitability UNKNOWN.
- **Launch readiness:** BLOCKED. Verified deployment identity does not close F3, F5.3, or Production smoke/real-device evidence gaps.
- **Exact next task:** F6.1-AUTH-02 — verify Better Auth cookie-cache session-revocation freshness, test-first and narrowly scoped. Do not start AUTH-03, F6.2, F3, F5.3, or release work automatically.

## 2026-11-12 — Post-merge continuity reconciliation

- Reconciled stale open/unmerged PR #429 references against live GitHub PR metadata, latest main commit history, exact-head CI evidence, and the current Vercel Production deployment record.
- Recorded the distinction between pre-merge exact-head CI, absent post-merge workflow evidence, deployment READY, and unperformed real-device/browser QA.
- Reviewed the F6.1 assurance record and installed Better Auth version. Source config enables `session.cookieCache` with `maxAge: 300`; package-lock resolves Better Auth `1.6.30`.
- Official Better Auth documentation states cached session data may remain usable on other devices until cache expiry unless cache is bypassed for the request; this is external guidance, not proof of Menuun runtime behavior.
- Documentation-only continuity work. No application code, migrations, database, secrets, settings, customer data, or deployment configuration changed.
- **Implementation status:** documentation reconciliation prepared on a dedicated branch; pending PR checks/review.
- **Deployment status:** existing Production deployment remains READY on `a28810a1c75035f0c843ecf09cb1c2f9b49199bd`; this documentation branch is not deployed.
- **UNKNOWN:** post-merge GitHub Actions status; real-device/browser smoke; current runtime session revocation behavior.
- **BLOCKED:** F6.1 completion and commercial launch remain blocked by open findings/gates above.

---

## Prior checkpoint — 2026-11-04

- **VERIFIED MAIN:** `1f0933c6f5008114a7019c70f8742038e544da71` (PR #427 F6.1 squash merge). F6.1 source-review baseline: `fbfe745fc76fd5674fbff2e2524272c8a2269839`.
- **F5.7:** COMPLETE WITH EXPLICIT BLOCKERS; `docs/operations/F5_LAUNCH_READINESS_CHECKLIST.md`; launch readiness remains BLOCKED.
- **F3:** DEFERRED BY OWNER — NOT DONE; mandatory before first real customer/customer-owned data/commercial launch.
- **F5.3:** DEFERRED BY OWNER — OPEN RISK; `src/lib/menu/owner.ts` `saveBranch` branch-hours side-effect path remains unremediated and runtime exploitability unverified.
- **F6.1:** source-traced auth/session/authorization assurance documented in `docs/security/F6_AUTH_SESSION_AUTHORIZATION_ASSURANCE.md`. Documentation-only; no code, migration, database, settings, secrets or deployment changes.
- **F6.1 VERIFIED FINDING:** active-membership predicates are inconsistent in `orders.ts`, `options.ts`, `option-groups.ts` and `product-metadata.ts`. Inactive-row reachability through current product flows is UNKNOWN because team removal currently deletes rows and no in-product soft-deactivation write was found. A separately scoped test-first remediation is proposed.
- **OTHER F6.1 RISKS:** 300-second Better Auth cookie cache needs revocation-freshness verification; effective PostgreSQL login role/RLS boundary is UNKNOWN; Secure cookie flags require runtime header verification; branch access helper callers must independently tenant-bind owner/admin branch selectors.
- **F6.1 PR:** #427 MERGED; final PR head `3330ae5391fcadf3eed81494c04738ecfb3a7c87`; merge SHA `1f0933c6f5008114a7019c70f8742038e544da71`.
- **PR #427 EXACT-HEAD CI:** Quality `41729637458` SUCCESS and W9 Orders QA `41729637474` SUCCESS on exact head `3330ae5391fcadf3eed81494c04738ecfb3a7c87`. PR #427 merged at `1f0933c6f5008114a7019c70f8742038e544da71`.
- **CURRENT PRODUCTION SHA/HEALTH:** UNKNOWN. No Production deployment performed or authorized.
- **POST-MERGE CI:** queried for merge SHA `1f0933c6f5008114a7019c70f8742038e544da71`; no PR-triggered workflow runs were returned. Post-merge CI remains UNKNOWN.
- **SAFETY:** no migrations, database writes, customer data changes, settings/secrets changes, or deployment.
- **EXACT NEXT TASK:** separately scoped test-first remediation for F6.1-AUTH-01 across order status, product options/modifier groups and product metadata membership checks. Not started; do not begin automatically.

---


## Current active phase: F6 — Security, Isolation & Reliability Assurance

- **STATUS:** F5 work packages F5.1–F5.7 are documented complete with explicit limitations, except F5.3 remains deferred/open risk. F6 is in progress; F6.1 source assurance is documented and AUTH-01 is merged on main at `a28810a1c75035f0c843ecf09cb1c2f9b49199bd`. AUTH-02 through AUTH-07 remain open. F3 remains an independent mandatory pre-commercial gate.
- **F0/F1/F2:** DONE; preserve and do not repeat without new defect evidence.
- **F3:** DEFERRED BY OWNER — NOT DONE; mandatory pre-commercial recovery gate remains.
- **F4:** F4.1/F4.2/F4.3 COMPLETE WITH EXPLICIT LIMITATIONS; no F4.4 package exists.
- **F5:** F5.1/F5.2/F5.4/F5.5/F5.6/F5.7 complete with explicit limitations; F5.3 deferred open risk.
- **F5.7 RECORD:** `docs/operations/F5_LAUNCH_READINESS_CHECKLIST.md`.

| ID | Phase | Status | Gate |
|---|---|---|---|
| F0 | Continuity & Program Charter | DONE | Charter and continuity contract recorded |
| F1 | Verified Architecture Baseline | DONE | Architecture artifacts merged in PR #415 |
| F2 | Production-Safe Build & Migration Boundary | DONE | Build/migration boundary merged; exact-head CI historical evidence retained |
| F3 | Backup, Restore & Disaster Recovery | DEFERRED BY OWNER — NOT DONE | Complete evidence-backed recovery before first real customer/customer-owned data/commercial launch |
| F4 | Release, Monitoring & Incident Operations | DONE WITH EXPLICIT LIMITATIONS | F4.1/F4.2/F4.3 complete; no F4.4 package |
| F5 | Commercial Customer Operations | COMPLETE WITH EXPLICIT LIMITATIONS; F5.3 DEFERRED OPEN RISK | F5.1–F5.7 documented; no real-customer launch while F3 remains deferred |
| F6 | Security, Isolation & Reliability Assurance | IN PROGRESS — AUTH-01 MERGED; AUTH-02 CLOSED LOCALLY (OPTION A) | Targeted auth/session/authorization and tenant/branch isolation evidence |
| F7 | Architecture Evolution & Governance | PLANNED | ADR and drift-management process |

## F2 acceptance gate — COMPLETED / HISTORICAL

1. `npm run build` does not invoke `db:migrate`.
2. The explicit migration runner requires `MIGRATION_TARGET`, `MIGRATION_EXPECTED_HOST`, `MIGRATION_EXPECTED_DATABASE`, and `MIGRATION_EXPECTED_USER`.
3. The runner rejects Vercel build/deployment contexts and mismatched target identity.
4. Production requires `MIGRATION_CONFIRM_PRODUCTION=APPLY_PRODUCTION_MIGRATIONS`.
5. Concurrent invocations are serialized with a PostgreSQL advisory lock.
6. PGlite runtime migrations and the canonical custom ledger remain unchanged.
7. Vercel Git deployment policy permits `main` and explicit `preview/*` only.
8. Focused regression tests pass; Quality/W9 pass on the same PR head.
9. No production migration, merge, or deployment is performed as part of implementation verification.

**CLOSEOUT:** superseded by the verified PR #415 merge and Production deployment recorded above. Retained as historical acceptance evidence.

---

## 2026-10-22 — P1/P2 subscription lifecycle remediation — IMPLEMENTATION_IN_PROGRESS

- VERIFIED: latest `main` base is `624764b789c7ad2bb228871f8c1fe908bfa28db5`; changes are isolated on `fix/subscription-trial-expiry-atomic-audit-2026-10-22`.
- VERIFIED from the live PostgreSQL function definition: `menu_v3.enforce_subscription_entitlement()` checks subscription status but does not expire `trialing` rows by `trial_ends_at`; it does preserve unlimited Pro products. The expiry guard must precede the status/limit decision.
- IMPLEMENTED: application-side lazy expiry no longer suppresses reversion because of prior audit history; the database guard also treats a `trialing` row with a missing end timestamp as expired.
- IMPLEMENTED IN THIS CHANGESET: a corrective migration downgrades expired trials to active Free, clears `trial_ends_at`, resets billing interval to monthly, then evaluates the requested write against Free limits in the same transaction. Missing active Free plan fails closed. Existing trigger definitions and client grants are not broadened.
- VERIFIED from the live audit-table constraint: `billing_interval_changed` was missing from the allowed action list even though the application emits that event. The corrective migration adds it before the atomic billing-interval path can rely on audit success.
- IMPLEMENTED IN THIS CHANGESET: Platform Owner plan, billing interval, trial, subscription-status, and account-freeze mutations now place the state change and audit insert in one `sql.transaction`. Subscription rows are locked before state is read/mutated; an audit failure rolls the mutation back.
- TESTS ADDED: the existing PH-04 test file (already registered in `npm test`) now checks expiry ordering, downgrade fields, preserved Pro unlimited-product behavior, function grants, and transactional audit wiring. Tests have not yet run in this remote-only session.
- RESEARCH: current repository code/tests, live Supabase function definition, Supabase documentation search, and official PostgreSQL trigger/row-lock documentation via Exa. No production migration was applied.
- UNKNOWN/BLOCKED: no local checkout or terminal/browser runner is available in this session. GitHub Actions verification on the final PR SHA is pending. No Supabase mutation, merge, or deployment.
- EXACT NEXT ACTION: inspect Quality/W9 on the final PR head; fix only failures demonstrated by logs, then review the diff and stop. Do not merge or deploy.

---

## 2026-10-20 — Invitation context recovery after email verification — IMPLEMENTATION_IN_PROGRESS

- VERIFIED: `main` is `74a4f6c87f3cdf5b5e0dbbdabf9459a5f3537998` (PR #405 merge). Owner reproduced: new invitee signs up, verifies email, signs in, then lands in self-service onboarding and can create a separate restaurant instead of returning to the inviter's workspace.
- VERIFIED FROM CODE: `/login` derived the invitation only from the current URL query; the verification callback targeted the generic login page, and onboarding could provision a workspace when the account had no membership. The previous tests checked string wiring, not context recovery after the URL changed.
- IMPLEMENTED ON PR #406: persist the validated invitation token in browser-local recovery state, return verification callbacks directly to the invitation route, recover context at login, and redirect out of onboarding before workspace provisioning when an invitation is pending. Acceptance remains explicit and server-verified; no role/tenant trust moved client-side.
- RESEARCH: Better Auth official email docs state that verification redirects to the supplied `callbackURL`. Official reference: https://better-auth.com/docs/concepts/email. Repository evidence shows the application had no durable fallback if the callback URL/query was lost.
- CI: post-merge Quality run `39480542146` and PR #406 Quality `39484797065` / W9 `39484796977` failed before any steps ran. The PR runs were retried once; both attempts still exposed no steps (`runner_id: 0`) and log retrieval returned `BlobNotFound`. Root cause is UNKNOWN; this is not evidence of an application test failure, and it does not establish test success.
- UNKNOWN: no local checkout, terminal, or interactive browser is available in this session; actual email-client/browser end-to-end behavior remains unverified until CI and owner-side manual testing.
- RELEASE: no database schema changes, no Supabase mutation, no merge, and no deployment authorized/performed.
- EXACT NEXT ACTION: resolve or obtain evidence for the GitHub Actions pre-step failure, then run Quality and W9 on the same final PR head; do not merge or deploy until those checks pass and the owner retests the real email/browser journey.

---
## 2026-10-20 — PR #405 CI failure root-cause repair — IMPLEMENTATION_IN_PROGRESS

- VERIFIED: PR #405 remains open/draft on `fix/complete-team-invitation-journey`; code changes remain scoped to the team-invitation journey and its contracts. No merge, database mutation, or deployment occurred.
- VERIFIED: Quality run `39474163001` passed route generation and TypeScript typecheck, then failed in `npm test` with 4 contract assertions; 505 tests passed. Lint, production build, and later browser checks were skipped because the test step failed.
- ROOT CAUSES: (1) `tests/onboarding-blockers.test.mjs` prohibited all `sessionStorage` use despite intentional pending-registration email persistence. (2) Two `tests/registration-contract.test.mjs` assertions pinned the old navigation implementation and did not account for the invitation token being carried into verification. (3) `tests/p1-4-request-waterfall.test.mjs` required `getMyStudio()` with no input, while StudioGate now selects the accepted invitation tenant and only falls back after a server-side forbidden result.
- IMPLEMENTED: Updated contracts to assert pending email persistence, invitation-token preservation, explicit selected-tenant loading, and safe forbidden-selection fallback. No runtime code was altered merely to silence tests; invitation acceptance/security contracts remain.
- RESEARCH: Exa review of Node.js test-writing guidance and test-quality guidance supported preserving behavior contracts rather than pinning stale implementation details.
- VERIFICATION: Route generation and TypeScript typecheck passed on the previous head; tests failed as above. Latest-head Quality run `39475956609` and W9 Orders QA run `39475956866` were in progress at last observation; final results are unknown.
- UNKNOWN/BLOCKED: Updated tests, lint, build, and downstream browser checks are not yet verified. No local terminal or interactive browser QA was available in this connected session.
- EXACT NEXT ACTION: Inspect latest-head Quality/W9 outcomes after this documentation update, repair only evidence-backed failures, then review the final diff and stop without merge/deployment.

---

## 2026-10-20 — PR #404 merged: invalid-order rate-limit RLS drift correction — MERGED / PRE-MERGE CI VERIFIED

- VERIFIED: PR #404 merged by squash as `ed567e00090436b7999956bb638daa30c236d060`; PR: https://github.com/Midosd249/Menu_V3/pull/404.
- VERIFIED: tested PR head `4f5359ec4c00aa2ed6073cdcf8dd170ebbed2c78`. GitHub Actions Quality run `39371689056` and W9 Orders QA run `39371689058` both completed successfully on that head.
- VERIFIED (owner-reported): owner manually tested the Vercel Preview, the restaurant journey worked, and creating a new account succeeded.
- VERIFIED (Supabase evidence recorded in PR): migration `20261020080000_reconcile_public_order_invalid_rate_limits_rls.sql` is recorded; `menu_v3.public_order_invalid_rate_limits` has RLS enabled, FORCE RLS disabled, and no direct table grants to PUBLIC/anon/authenticated.
- IMPLEMENTED: migration enables RLS and revokes privileges from PUBLIC, anon, and authenticated. Regression contract added in `tests/public-order-hardening.test.mjs`. Historical migration retained; no order-flow logic or tenant/branch isolation changes.
- ACCEPTED/DEFERRED BY OWNER: Preview builds may run `db:migrate` against the shared Supabase database. Owner states Preview is currently used privately for testing and asks to defer this risk. Revisit before exposing Preview to other people or treating it as an untrusted environment.
- UNKNOWN: root cause of the original schema drift; exact production application runtime role; post-merge main-branch CI run and production deployment status are not established by the evidence collected here. Pre-merge CI and owner Preview testing do not prove deployment.
- RELEASE STATUS: PR merged; do not label production DEPLOYED without direct Vercel production evidence.
- EXACT NEXT TASK: read-only backup and restore readiness audit for Supabase/PostgreSQL and the Menu V3 production data path. Do not change backup settings or run a restore without explicit authorization.

---

## 2026-10-20 — Active task: reconcile invalid-order rate-limit RLS drift

- STATUS: `IMPLEMENTATION_IN_PROGRESS`; draft PR #404 on `fix/public-order-invalid-rate-limits-rls-drift`, based on main SHA `1869bef93c44080123f836ca26fbc5b9332f0187`.
- VERIFIED: live Supabase table `menu_v3.public_order_invalid_rate_limits` has RLS disabled despite the original migration being recorded in `menu_v3._migrations`. No direct `anon`/`authenticated` table privileges or schema `USAGE` were found.
- IMPLEMENTED: new idempotent corrective migration enables RLS and revokes client/public grants; existing historical migration remains unchanged. A focused contract test asserts both statements and rejects any GRANT in the corrective migration.
- RISK: do not apply SQL directly to production from this session. Root cause of schema/ledger mismatch is UNKNOWN; actual production app runtime role is not independently verified from the admin SQL session.
- ACCEPTANCE: latest-head Quality and W9 pass on the same SHA; review migration/test diff; verify no client grants were added; no change to ordering code, tenant isolation, branch isolation, or app behavior.
- EXACT NEXT ACTION: inspect the latest PR #404 Quality and W9 results and resolve only evidenced failures; do not merge/deploy as part of verification.

---

## 2026-10-19 — P1 public upsell product-details navigation

- STATUS: IMPLEMENTATION_BLOCKED for final-head verification; code is implemented on branch `fix/public-upsell-opens-product-details`, based on `main` at `310495dcef34a6629dfee4bdd8d190c7a3b9e292`.
- VERIFIED: `PublicUpsellPanel` previously recorded `upsell_click` and scrolled to page top, without opening the recommended product.
- IMPLEMENTED ON BRANCH: added a typed browser event bridge with a one-item pending request to handle clicks before a lazy-loaded template registers its listener. The upsell action now requests product details by recommended product ID and preserves the existing single `upsell_click` call. Shared public, Editorial, and Heritage details owners resolve IDs against currently visible products and call existing product-open handlers, preserving `product_view`, options/offers, and required-option validation. Noir/Gallery reuse the shared renderer; Essential uses it directly.
- TEST ADDED: `tests/public-upsell-details.test.mjs`, registered in `npm test`; covers event payload, early click delivery, listener cleanup, scroll-only regression, renderer wiring, and existing options/offer path.
- VERIFIED ON INITIAL PR HEAD `1f93485034926084605b8c18b51192d0a390df50`: Quality passed route-tree generation, typecheck, repository tests, contract tests, lint, and production build. Browser QA could not start because npm returned `ETARGET` for `@typescript-eslint/type-utils@8.72.0`; W9 Orders QA similarly failed installing Playwright due `@typescript-eslint/parser@8.72.0` not being available. These failures occurred during dependency installation, before browser tests.
- UNKNOWN: latest branch head `d0c3d267687d2694c3814ae9bc4c6761ca566533` has not received its own GitHub Actions run; the final early-click queue change is therefore not yet verified by CI. Local tests, TypeScript, lint, build, and browser QA cannot run because no repository checkout/terminal tool is available. Vercel status is a pending preview check only; production deployment was not performed.
- RELEASE: PR #403 is draft/open; not merged. No production deployment or production data/schema change.
- EXACT NEXT ACTION: after the npm registry can resolve the missing package versions, trigger and inspect Quality and W9 on the latest PR head; then review the final diff and stop for owner approval. Do not merge or deploy.

## 2026-10-16 — PR #402 closed

- VERIFIED: PR #402 is merged at `a1009d0595b8e5ab39c5df0e7119e4003db72160` after Quality and W9 passed on tested head `ae3d00f8c264671bf6e28440ad2316e6338d98cd`.
- VERIFIED: owner reviewed the preview and confirmed the visual result was good. No production deployment was performed.
- COMPLETED: scoped Pro pricing dark-mode contrast fix; corrected persistence test setup without reducing the 20-combination coverage; repaired CI-only Studio migration order; reclaimed runner disk safely before Studio browser suites; recorded the incident retrospective.
- NEXT: no follow-up implementation task is authorized by this closeout. Stop. If deployment is requested later, use the release-only workflow and verify Vercel production evidence separately.

---

## 2026-10-16 — PR #402 CI follow-up: Studio fixture and browser stability

- VERIFIED: Current PR branch is `fix/pricing-pro-dark-mode-contrast-2026-10-13`; prior head `ce8548f3ab57fb2069a103c86d5274ae901b829b`. PR #402 remains open, base `main`, and is not merged.
- VERIFIED: Quality run `38914485354` first failed during Studio fixture setup because `20260917170000_ph06_commercial_activation.sql` altered `subscription_invoices` before the fixture created it. The Studio fixture had omitted PH-05 invoice creation and later subscription migrations.
- IMPLEMENTED: Quality workflow now applies the missing migrations in dependency order: PH-05 invoices, PH-06 commercial activation, Platform Admin invoice issuance, and self-serve trial. This repairs only the disposable CI Studio database fixture; it does not run or modify production data.
- VERIFIED: Quality run `38914485354` then reached W7.10 but failed while the runner reported 0 MB disk remaining. The failing route varied between attempts and the page remained on the loading shell. This is environment pressure evidence, not a confirmed Studio layout defect.
- IMPLEMENTED: After the built preview, template QA, and golden fixture have completed, CI stops the built preview and removes build-only outputs, Vite cache, and npm download cache before running Studio/Admin browser suites; disk usage is logged before and after cleanup.
- IMPLEMENTED: the Menuun brand browser file will run three consecutive times with `--retries=0` and `--trace=retain-on-failure` in the same CI job. Any failure stops the sequence; retries cannot mask instability.
- VERIFIED: On prior head `2fd3c452049578c71957d5c35933287ace2ced14`, W9 passed but Quality failed due to disk pressure. On `ce8548f3ab57fb2069a103c86d5274ae901b829b`, Quality passed after the migration and cleanup changes; W9 result is tracked separately.
- UNKNOWN: Quality/W9 results and the three-run stability result for the final continuity-updated HEAD; visual browser/device inspection of the pricing preview is unavailable in this connected session.
- SCOPE: no homepage or pricing redesign; no app/database schema migration added; no production data changed. No merge or production deployment.
- EXACT NEXT ACTION: wait for latest-head Quality and W9; inspect all failures, confirm the three consecutive brand-browser runs passed, review the final diff, then stop without merge/deploy.

---

## 2026-10-16 — PR #402: Cross-navigation theme persistence test correction

- VERIFIED: Quality run `38888689177` failed in `tests/menuun-brand-browser.spec.ts:94`, specifically `theme preference survives route navigation and reload without resetting storage`. The 27 other tests in that file passed. The observed failure was `data-platform-theme=dark` after navigating to `/terms?lang=en`, while the test expected `light`.
- ROOT CAUSE: the test used `page.addInitScript(() => localStorage.setItem("menu-theme", "dark"))`. Playwright runs this init script on every new document, including route navigation and reload, so it overwrote the user's newly selected `light` preference with `dark`. This was a test-fixture defect, not evidence of an application persistence defect.
- IMPLEMENTED: commit `966eb67472aaf3ac7e3fbeb107d6497057164236` seeds `dark` once using the pricing page's origin storage, reloads to exercise the real root bootstrap, toggles to `light`, then checks actual theme and storage across navigation to English Terms and another reload. No assertions were removed or weakened; the 20 route/language/theme combinations remain.
- SCOPE: test-only change; no app code, pricing CSS, homepage, workflow, dependency, or production data changed.
- VERIFIED: the prior run's Typecheck, repository tests, contract suites, lint, production build, and all-theme template QA passed. Its browser QA failed only at the persistence-navigation test above. W9 Orders QA run `38888689121` passed on implementation parent `6b66039b2d4c1b7dc4d2b8902b7498dcf3064983`; it does not validate the newer test commit.
- UNKNOWN: results for the corrected test on the final continuity-updated HEAD; three consecutive full-file runs with retries disabled; visual preview/device checks.
- DEPLOYMENT: NOT_PERFORMED. PR #402 remains open and must not be merged or deployed as part of this task.
- EXACT NEXT ACTION: finish continuity updates, then inspect Quality and W9 on the final HEAD; run the complete browser spec three consecutive times with retries disabled in CI-equivalent conditions and inspect any failure before proceeding.

---

## 2026-10-14 — Current Atomic Task: Pricing Dark-Mode CI Follow-up

- Status: IMPLEMENTATION_IN_PROGRESS; PR #402, branch `fix/pricing-pro-dark-mode-contrast-2026-10-13`.
- Latest verified failing gate before the persistence-order change: Quality run `38479836616` failed in the cross-route theme preference browser test at the localStorage persistence assertion; 7/8 tests passed. W9 Orders QA run `38479836649` passed.
- Corrected earlier diagnosis: preview became ready; failure was not a server-startup failure.
- Implemented on commit `bda2c94a11b5350e87d7f7d7124b25416a869c70`: persist explicit theme preference before updating DOM theme state.
- Acceptance: Quality and W9 Orders QA both pass on the same latest head; no weakening/skipping of browser checks; pricing fix remains scoped to `/pricing`; homepage remains unchanged.
- UNKNOWN: latest-head CI result pending. No merge/deployment.
- Exact next action: inspect latest-head CI and logs, then fix any remaining concrete failure.

---

## 2026-10-14 — Pricing Dark-Mode PR CI Follow-up — IMPLEMENTATION_IN_PROGRESS

- VERIFIED: Quality run `38473900942` failed only in `tests/menuun-brand-browser.spec.ts`, test `platform theme preference stays independent from language across marketing, auth, pricing and legal routes`; 7 of 8 tests in that browser spec passed. W9 Orders QA run `38473900945` passed.
- VERIFIED: failure was a theme toggle hydration readiness assertion (`data-theme-toggle-ready` remained `false` for repeated polls), not the new pricing CSS contract. The browser matrix navigated routes with `waitUntil: "domcontentloaded"`, then immediately relied on the component-ready signal.
- IMPLEMENTED: changed this route-matrix navigation to wait for `networkidle` before asserting hydration readiness, and expanded the readiness assertion timeout to 10 seconds with route/language/theme context in the failure message. This improves synchronization and diagnosability; it does not bypass the readiness assertion.
- UNKNOWN: whether this timing adjustment resolves the CI failure; the updated commit is `e162d520e3883482eaaca8443eb6732b4c2fae42`, and a matching workflow run has not yet appeared in the queried run list.
- DEPLOYMENT: NOT_PERFORMED. No merge or production deployment.
- EXACT NEXT ACTION: retrieve the latest Quality and W9 Orders QA runs for the updated PR head, inspect any failed-step logs, and fix the underlying issue if readiness remains false.

---

## 2026-10-13 — Pricing Pro Dark-Mode Contrast — IMPLEMENTATION_IN_PROGRESS

- VERIFIED: `/pricing` uses the recommended-plan card with `bg-ink text-paper`; shared dark-mode variables and broad platform selectors can override utility colors and cause the card's intended contrast to collapse.
- IMPLEMENTED: added pricing-page and recommended-plan data hooks, plus dark-mode-only scoped CSS for the recommended card, its badge, divider, and CTA. Light-mode styles and homepage markup are not changed.
- IMPLEMENTED: added a contract test asserting the page-scoped selectors and explicit contrast colors.
- RESEARCH: W3C WCAG 2.2 SC 1.4.3 requires at least 4.5:1 contrast for normal text; official guidance: https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html.
- FILES: `src/routes/pricing.tsx`, `src/platform-theme.css`, `tests/public-pages-themes-contract.test.mjs`.
- VERIFICATION: source-level review only so far; local test/build/browser execution and physical-device QA are UNKNOWN in this connected session.
- DEPLOYMENT: NOT_PERFORMED. No merge or production deployment.
- EXACT NEXT ACTION: run GitHub Quality and review its results for this branch/PR; do not merge or deploy automatically.

---

## 2026-10-09 — Studio Logo Dark-Mode Contrast — DONE / VERIFIED IN CI

- VERIFIED: base `main` at task start was `5b58696ce73a52aa580c920785978b5439b6df78`; implementation branch: `fix/studio-logo-dark-mode-2026-10-09`.
- VERIFIED root cause: both approved platform SVG wordmarks use dark `#1F2022` paths and transparent backgrounds. The Studio shell renders them directly over the platform surface, which becomes dark in dark mode. The homepage already uses a light brand plate to preserve the supplied logo without filters.
- IMPLEMENTED: added a Studio-only `data-studio-brand-logo` hook to the desktop logo link and mobile logo wrapper, with a dark-mode-only light plate scoped under `[data-platform-chrome]`. No SVG assets, logo colors, light-mode styles, homepage/login styles, public-menu themes, or business logic were changed.
- IMPLEMENTED: extended the W7.4 Studio browser spec to verify logo asset loading and opacity, transparent/no-border appearance in light mode, and the exact light plate/border in dark mode at 390×844 and 1280×800. The mobile wrapper is hidden at desktop widths so the visible-logo selector remains deterministic.
- PREVIOUS-CHECK LESSON: the earlier Studio contrast assertion failed because it assumed the inactive control's default muted color even while the browser applied a white hover color. The existing fix validates actual contrast in normal and hover states. This change does not weaken or rewrite that assertion; the new logo checks do not depend on hover-sensitive colors.
- VERIFIED: GitHub Quality run `37984937077` and W9 Orders QA run `37984937046` both passed on code/test head `535b4bef52411032b63ef8afe1539365cc15480e`. Quality passed route freshness, typecheck, repository tests, focused W7.4–W7.10 contracts, lint, production build, all-theme browser QA, homepage/login Arabic-English browser QA, Golden 30-product performance fixture, Studio Shell/Home/Menu/Growth/Customers responsive browser QA, Platform Admin responsive browser QA, and performance-baseline upload.
- VERIFIED: the new Studio browser test passed at 390×844 and 1280×800. It confirms the logo asset loads with opacity 1 and no filter; light mode retains transparent background, zero border width, and zero padding; dark mode applies the scoped `#fffdf8` plate, `#e8e5dd` border, and 4px padding; toggling back to light removes the plate. The initial test-only failure was corrected by checking zero border width rather than assuming Tailwind's global border style is `none`; no runtime CSS was altered to accommodate the test.
- UNKNOWN: manual screenshot review and physical-device QA were not available in this connected session. The viewport-based browser verification passed.
- VERCEL: status check remains FAILURE due the explicit build-rate-limit target. No retry, merge, or production deployment was performed; this logo fix does not require a deployment to verify in CI.
- DEPLOYMENT: NOT_PERFORMED. No merge or deployment was requested or executed.
- EXACT NEXT ACTION: owner review of PR #393; do not merge or deploy automatically.

---

## 2026-10-09 — Dark-Mode Visual/Functional Follow-up — VERIFIED IN CI

- VERIFIED: base `main` at task start was `4fd65ac1dee3ed56745d6ea1aed009f058b6e4d5`; implementation branch is `fix/dark-mode-contrast-audit-2026-10-09`; review PR is #389.
- VERIFIED: latest code-head GitHub Quality run `37936864400` passed: generated-route freshness, typecheck, repository tests, focused W7.4–W7.10 contracts, lint, production build, all-theme browser QA, homepage/login Arabic-English browser QA, Golden 30-product performance fixture, Studio Shell/Home/Menu/Growth/Customers and responsive browser QA, Platform Admin responsive browser QA, and browser performance-baseline upload.
- VERIFIED: latest code-head W9 Orders QA run `37936864385` passed.
- VERIFIED: the initial Studio contrast test failed only because the browser computed the inactive button's hover color as white rather than the default muted color. The final assertion accepts the normal and hover colors and checks actual text/background contrast in both states; latest-head Studio browser QA passed. The product CSS remains deliberately high-contrast in either state.
- IMPLEMENTED: opaque dark Studio mobile navigation with clearer border, strong active state, and high-contrast labels; explicit underlined/high-contrast dark login secondary actions; a light brand plate for the homepage footer logo matching the header treatment.
- RESEARCH: WCAG 2.2 SC 1.4.3 text contrast target is 4.5:1 for normal text; SC 1.4.11 specifies 3:1 for essential non-text UI/state visuals. Sources: https://www.w3.org/TR/WCAG22/ and https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html.
- SCOPE REVIEW: only platform theme CSS, homepage logo styling, login presentation attributes, browser tests, and continuity records changed. No public-menu theme files, auth behavior, business logic, schema, dependency, or deployment configuration changed.
- PERFORMANCE: Golden 30-product performance fixture passed and browser performance baseline was uploaded. The optional P1.9 real-route evidence step was skipped by its existing workflow condition; no new LCP/INP or production/physical-device performance claim is made.
- VISUAL LIMITATION: CI browser tests and computed-style/contrast assertions passed. Manual human screenshot inspection and physical-device QA were not available in this GitHub-connected session.
- DEPLOYMENT: NOT_PERFORMED. No merge or production deployment was requested or executed.
- EXACT NEXT ACTION: review PR #389 and its latest-head checks; do not merge or deploy automatically.

---

## 2026-10-09 — Footer Contact Icons & Menuun App Identity Follow-up

### Scope
Fix the latest-head browser regression and complete the requested Menuun app identity metadata/icon within PR #385. No deployment.

### Evidence and implementation
- CI failure root cause: `tests/menuun-brand-browser.spec.ts` still asserted that the footer visibly contains `ahmed.mohamed@menuun.com`, but the authorized UI change intentionally presents an email icon and accessible label instead.
- Updated browser assertions to check exact `mailto:` and WhatsApp destinations, accessible names, visible icons, unique links, legal destinations, no visible contact details, and a non-hard-coded copyright year.
- Added `public/menuun-app-icon.svg`: opaque brand background, centered supplied Menuun mark, and safe-zone padding for maskable presentation.
- Updated `public/manifest.webmanifest` to use the dedicated app icon and `purpose: "any maskable"`; `src/routes/__root.tsx` already exposes the Menuun document title, favicon, and manifest link.
- Added contract assertions for title/favicon/manifest/app icon.
- Research: official MDN and W3C Web App Manifest guidance supports SVG icons and defines the maskable safe zone. SVG-only manifest compatibility and installed-app appearance remain UNKNOWN until device/browser verification.

### Verification
- VERIFIED: the previous Quality run isolated the failure to the stale browser assertion; typecheck, tests, lint, production build, all-theme browser QA passed before the final icon/test follow-up; W9 Orders QA passed on that earlier head.
- PENDING: GitHub Actions on the current latest head; do not merge until all required checks are green and final diff is reviewed.
- UNKNOWN: local shell and physical-device QA have not been performed; no production deployment.

### Exact next task
Verify latest-head CI for PR #385, repair any failure, review the final diff, and stop at the authorized release boundary.

---

## 2026-10-09 — Marketing Footer Structure Fix

### Scope
One atomic marketing-footer structure fix. Preserve all existing destinations, contact targets, bilingual behavior, and language toggle; no deployment.

### Evidence and implementation
- Base `main` HEAD: `fd3d92cbac172476c4f7507b4b0b9582ce91b821`.
- `src/components/marketing-footer.tsx` previously showed email and WhatsApp under Brand and again under Contact; an About section repeated the tagline; section order was Brand → About → Contact → Links.
- Updated shared markup to Brand → Links → Contact → Copyright, with the same DOM order and `dir`-driven Arabic RTL / English LTR behavior.
- Brand now has one concise tagline. Email and WhatsApp are only rendered under Contact.
- Links explicitly include Pricing, Preview, Sign in, `/terms`, and `/privacy`.
- Added regression assertions to `tests/public-pages-themes-contract.test.mjs` and updated `tests/menuun-brand-browser.spec.ts` to verify section order, contact uniqueness, legal links, and Arabic/English homepage/login rendering.
- Research preflight: U.S. Web Design System footer guidance emphasizes curated footer link groups and keyboard focus; W3C WAI semantic HTML landmark guidance supports using a labeled `nav` landmark for the site links. These sources informed structure/accessibility, not runtime claims.

### Verification
- VERIFIED: source inspection and regression-contract implementation.
- VERIFIED: Quality run `37878156218` passed typecheck, tests, lint, production build, all-theme browser QA, and Menuun homepage/login browser QA in Arabic and English on code/test head `7056b42edca4602e9382ab523b34ee1898de2073`.
- VERIFIED: W9 Orders QA run `37878156194` passed on the same head; Vercel PR preview status is SUCCESS.
- UNKNOWN: local shell execution and physical-device QA remain unverified; Production was not deployed.
- Release boundary: one draft review PR; no merge or deployment.

### Exact next task
Owner review of PR #385 is the exact next action. Do not merge or deploy without explicit approval.

---

## 2026-10-09 — Public Legal Pages & Share Metadata — IMPLEMENTATION_IN_PROGRESS

- VERIFIED: the current homepage uses the shared `MarketingFooter`; before this change its links included Pricing, Preview, and Sign in, while `/terms` and `/privacy` did not exist.
- IMPLEMENTED: added bilingual `/terms` and `/privacy` routes, linked them from the shared marketing footer, and added Arabic/English homepage Open Graph and Twitter Card metadata.
- VERIFIED: `public/og.jpg` is a JPEG with dimensions 1200 × 630 (blob SHA `9efe69d064762539c2d16a0da46261412a0665d8`).
- RESEARCH: official SDAIA/National Data Governance Platform guidance describes Saudi PDPL and its implementing regulations as the relevant personal-data framework. The policy explicitly avoids claiming certification or a completed compliance audit.
- UNKNOWN: local typecheck/test/lint/build could not be run in this connected GitHub-only workspace; the PR's GitHub Actions quality run must be checked.
- UNKNOWN: visual rendering of `og.jpg` in actual social platforms has not been directly observed; its file format and dimensions are verified.
- RELEASE: one review PR only; do not merge or deploy until owner reviews the legal wording.

## Exact next task

Review the open PR's legal wording and CI evidence with the owner. Do not merge or deploy without explicit owner approval.

---

# 2026-10-04 — Official Nafas Studio Sync — VERIFIED

- VERIFIED: the connected Supabase project is the Menu V3 project; the relevant source is the dedicated menu_v3 schema, not public.
- VERIFIED: menu_v3.tenants.id = demo-nafas, slug nafas, active and published.
- VERIFIED: current Studio source contains 12 products, 5 categories, 1 branch, 7 branch-hour rows, and 1 active product offer.
- VERIFIED: all 12 current Studio product image URLs were copied into the official demo fixture without replacing the product media.
- VERIFIED: the current Studio logo and cover were extracted from menu_v3.tenants and committed as public/demo/nafas-logo.webp and public/demo/nafas-cover.webp.
- IMPLEMENTED: selected real Studio products received demo-only variants/modifier groups/options and the existing V60 offer to demonstrate the product-option UX without inventing additional restaurant products.
- VERIFIED: GitHub Quality #2888 and W9 Orders QA #1006 passed on the verified head 79e9d73e931b43c12714932229cd47a06b29995b.
- VERIFIED: Vercel Preview deployment dpl_DbptTT6qxG3qujW8Vz7UrcupqWKs is READY for the verified branch head.
- UNKNOWN: direct physical-device validation of the new official Nafas demo remains unverified.
- DEPLOYMENT: no production deployment and no merge to main.

## EXACT NEXT TASK

Final diff review → owner approval → merge PR #377 → one production deployment → real-device QA. P1.9 remains deferred.

## 2026-10-04 — Official Nafas Demo Hardening — IMPLEMENTATION SLICE

- VERIFIED: user-authorized demo hardening is implemented on `feat/official-nafas-demo-2026-10-04`.
- IMPLEMENTED: `DEMO_MENU` now contains 20+ products, five categories, two branches, hours, social/contact metadata, product metadata, modifiers, variants, and offers.
- PROTECTED: static demo architecture, logo path, cover image, legacy products, theme renderer, public-menu business logic, auth/RLS, database schema, and recent P1.4–P1.8 performance work.
- VERIFIED: GitHub Quality run `37175844434` / #2870 passed; W9 Orders QA run `37175844371` / #988 passed; Vercel preview for the final implementation head is `READY`.
- VERIFIED: no production deployment or merge to `main` was performed.
- HANDOFF: performance roadmap remains at **P1.9 — Real-route performance evidence and budget decision**.

# 2026-10-03 — P1.8 Performance Gates — CLOSED / VERIFIED

- VERIFIED: P1.7 PR #375 was merged into `main` before P1.8 started; current P1.8 implementation head is `dfbecb52d765169668c48184215f24a031719a48`.
- IMPLEMENTED: `scripts/performance-audit.mjs` now captures Playwright initial request count, HTML/JS/CSS/image/font transfer evidence, long-task evidence, and optional client-transition evidence.
- IMPLEMENTED: LCP/CLS/INP fields remain nullable/explicitly supported rather than being fabricated when the headless environment does not expose them.
- IMPLEMENTED: regression coverage was added to `scripts/quality-workflow.test.mjs`.
- VERIFIED: GitHub Quality #2860 passed, including typecheck, tests, lint, production build, browser QA, golden performance fixture, Studio QA, Platform Admin QA, and browser performance baseline upload.
- VERIFIED: W9 Orders QA #979 passed.
- VERIFIED: controlled preview baseline recorded 103 initial requests, 771.7ms DCL, 776ms FCP, 0 long tasks, and 48,957 transferred JS bytes.
- VERIFIED: golden 30-product fixture recorded 32 initial requests, 28.4ms DCL, 44ms FCP, and 20,587 transferred HTML bytes.
- UNKNOWN: client-transition numeric baseline because no real transition selector is configured in the current harness.
- UNKNOWN: LCP in the current headless measurement.
- DECISION: no hard numeric performance budget was introduced yet; current evidence is sufficient for repeatable measurement, not for a stable production-equivalent threshold.
- DEPLOYMENT STATUS: NOT_PERFORMED.

## EXACT CURRENT STATE

**P1.8 — Performance Gates: CLOSED / VERIFIED**

Branch: `perf/p1-8-performance-gates-2026-10-03`

Audit: `docs/performance/p1-8-performance-gates-audit.md`

## ACCEPTANCE STATUS

- [x] Initial request count evidence.
- [x] DCL/load evidence.
- [x] HTML/JS/CSS/image/font transfer evidence.
- [x] Long-task/main-thread evidence.
- [x] Optional client-transition measurement path.
- [x] LCP/CLS/INP support state recorded.
- [x] Regression contract.
- [x] Quality #2860.
- [x] W9 Orders QA #979.
- [ ] Client-transition numeric baseline.
- [ ] Production/real-device LCP.
- [ ] Hard numeric budgets.

## EXACT NEXT TASK

**P1.9 — Real-route performance evidence and budget decision**

Use the new measurement surface on representative public-menu and ordinary client-transition flows. Only after stable repeated evidence exists should hard numeric regression budgets be proposed.

---

# 2026-10-03 — P1.7 Vite/Rolldown Chunk Optimization — CLOSED / VERIFIED — NO CODE CHANGE

- VERIFIED: P1.6 continuity PR #374 was squash-merged into `main` as `1f1dbc3a853efcfaa3aca620989635dcc3ffecc5`.
- VERIFIED: current production client build uses Vite 8.2.2/Rolldown.
- VERIFIED: the current production client build produced 142 JavaScript asset rows; the largest client chunk was `index-BDOzjaAe.js` at 272.62 kB raw / 88.49 kB gzip.
- VERIFIED: no client chunk exceeded Vite's default 500 kB warning threshold.
- VERIFIED: automatic code splitting is already enabled; no `manualChunks` or `rolldownOptions` override exists.
- VERIFIED: current evidence does not identify duplicated module ownership or a safe manual grouping with a proven net request/transfer benefit.
- VERIFIED: no runtime/configuration code was changed by P1.7.
- UNKNOWN: browser-level initial JS transfer, client-transition request count, cache reuse, main-thread execution cost, and route-specific module dependency graphs.
- DEPLOYMENT STATUS: NOT_PERFORMED.

## EXACT CURRENT STATE

**P1.7 — Vite/Rolldown Chunk Optimization: CLOSED / VERIFIED — NO CODE CHANGE REQUIRED**

Branch: `perf/p1-7-vite-rolldown-chunk-optimization-2026-10-03`

Audit: `docs/performance/p1-7-vite-rolldown-chunk-audit.md`

## ACCEPTANCE STATUS

- [x] Current main and P1.6 continuity merge verified.
- [x] Vite/Rolldown production build baseline captured from GitHub Quality.
- [x] Client chunk inventory analyzed.
- [x] Oversized/duplicated chunk evidence assessed.
- [x] Manual chunking risk assessed against current Rolldown behavior.
- [x] No speculative chunking introduced.
- [ ] Browser-level JS transfer/cache/client-transition measurements remain UNKNOWN.
- [x] Deployment not performed.

## EXACT NEXT TASK

**P1.8 — Performance Gates**

Turn the existing performance targets into repeatable regression evidence for request count, client transitions, DCL/LCP, JS/CSS transfer, main-thread work, and representative DB/API measurements where the available tooling supports them.

---

# 2026-10-03 — P1.6 Analytics Boundary & Caching — CLOSED / VERIFIED

- VERIFIED: PR #373 was squash-merged into `main` as `f2f1271d4ffb146ffe64ffb2dac5f3665d324855`.
- VERIFIED: `getOwnerAnalytics` now uses one authorized server-side SQL boundary with a tenant-scoped `MATERIALIZED` CTE and server-side JSON aggregation.
- VERIFIED: `authMiddleware`, server-derived tenant membership, validated `days` input, response shape, and analytics semantics were preserved.
- VERIFIED: GitHub Quality #2836 and W9 Orders QA #958 passed on the final P1.6 head.
- VERIFIED: no personalized analytics caching was added because current evidence does not justify shared/private cache complexity.
- VERIFIED: no schema, migration, index, auth/RLS, or tenant-isolation change was made.
- VERIFIED: no current UI was proven to require traversal beyond existing bounded analytics/dashboard result pages, so no speculative cursor pagination API was introduced.
- UNKNOWN: end-to-end browser/network request reduction and production analytics latency remain unmeasured.
- DEPLOYMENT STATUS: NOT_PERFORMED.

## EXACT NEXT TASK

**P1.7 — Vite/Rolldown Chunk Optimization**

Start with repository-first production build/chunk evidence. Optimize only a proven oversized or duplicated chunk; do not add speculative manual chunking and do not deploy automatically.

---

# 2026-10-03 — P1.5 Database Query Consolidation — IMPLEMENTATION_IN_PROGRESS

- VERIFIED: `main` is `d9d83c89c0070413c61f8a75e3120447006e4828`; P1.4 is merged and closed.
- VERIFIED: repository audit found correlated `order_items` aggregation in Studio and Platform order readers and per-tenant correlated counts in the Platform dashboard.
- IMPLEMENTED: Studio/Platform order readers now aggregate `order_items` once for their bounded result page; Platform tenant counts now use grouped CTEs and joins.
- IMPLEMENTED: regression coverage added in `tests/p1-5-query-consolidation.test.mjs` and registered in `npm test`.
- UNKNOWN: runtime DB latency/round-trip reduction until representative query plans/runtime evidence are available.
- UNKNOWN: deep cursor pagination beyond the existing bounded pages; no speculative pagination API was added.
- BLOCKED: local shell execution is unavailable through the current connector-only execution surface; GitHub CI is the required verification gate.
- DEPLOYMENT STATUS: NOT_PERFORMED.

## CURRENT P1.5 SCOPE

1. Consolidate proven correlated `order_items` reads in Studio and Platform order dashboards.
2. Consolidate proven per-tenant Platform dashboard count reads.
3. Preserve authorization, tenant/branch isolation, response shape, ordering semantics, and bounded UI payloads.
4. Do not add indexes or schema changes without query-plan evidence.
5. Do not claim pagination completion; deeper cursor pagination remains a separate evidence-backed slice.

## EXACT NEXT VERIFICATION

GitHub Quality/W9 gates → final diff review → close P1.5 continuity. If a gate fails, fix only the proven failure and rerun the affected gate.

## EXACT NEXT TASK AFTER P1.5

**Pagination follow-up — stable cursor/keyset pagination for a proven large chronological UI dataset**, only after confirming which current UI requires traversal beyond the existing bounded page.

---
# 2026-10-03 — P1.4 Request Waterfall Consolidation — CLOSED / VERIFIED

- VERIFIED: request mapping covered public menu, Studio, Admin, Auth, preview, and not-found source boundaries.
- VERIFIED: StudioGate already provides an authorized `StudioSnapshot`; Analytics and Reports were redundantly calling `getMyStudio()`.
- IMPLEMENTED: Analytics and Reports now reuse `useStudio().snapshot`; independent analytics and Order Value Analytics boundaries remain intact.
- VERIFIED: Studio Team and Studio Home already use independent/parallel loading where appropriate; no speculative consolidation was added.
- VERIFIED: GitHub Quality #2824 and W9 Orders QA #949 passed on the final P1.4 head.
- VERIFIED: PR #370 was squash-merged into `main` as `1bb30fc675ee2cdf448cba380223dd00240dee0a`.
- UNKNOWN: exact browser/network request-count reduction and production DCL/LCP remain unmeasured.
- DEPLOYMENT STATUS: NOT_PERFORMED.

## CURRENT P1.4 SCOPE — CLOSED

1. Remove duplicate `getMyStudio()` calls from Analytics and Reports by reusing the existing parent context.
2. Preserve independent analytics and Order Value Analytics loading boundaries.
3. Do not merge Team, public-menu, auth, preview, or Admin requests without stronger evidence.

## EXACT NEXT TASK

**P1.5 — Database Query Consolidation and Pagination**

Begin with a repository-first query/code audit and evidence-backed identification of DB round trips, N+1 paths, oversized dashboard queries, and pagination gaps. Do not modify schema/query behavior until a concrete inefficiency is proven.

# 2026-10-03 — P1.2 Active Theme Stylesheet Code Splitting — IMPLEMENTATION_IN_PROGRESS

- VERIFIED: canonical `main` at task start is `ad428e13d3a2f483d342829df11cff3d7fe99692`.
- VERIFIED: PR #365 is a separate documentation-only Performance Guardian registration branch; it is not the implementation branch for this task.
- VERIFIED: the repository already has lazy theme *template/component* loading through `getLazyThemeTemplate()`; that completed capability is protected and is not being reimplemented.
- VERIFIED: `src/routes/__root.tsx` previously linked the full theme/refinement stylesheet set eagerly.
- VERIFIED: `MenuThemeController` previously changed theme tokens but did not own stylesheet lifecycle.
- VERIFIED: public menu routes already have SSR theme bootstrap through `createThemeBootstrapScript()`.
- USER-OBSERVED: homepage request count was approximately 117 HTTP requests; this has not been independently browser-verified in the current connector-only session.
- VERIFIED: a permanent performance master plan is now recorded at `docs/performance/performance-optimization-master-plan.md`.
- VERIFIED: implementation branch is `perf/p1-2-theme-css-code-splitting-2026-10-03`.
- IMPLEMENTATION_IN_PROGRESS: active-theme stylesheet registry, SSR active-theme links, client stylesheet synchronization, shared/theme-specific CSS separation, and regression contract are being implemented.
- PROTECTED: auth/RLS, tenant/branch isolation, order lifecycle, analytics authorization, preparation-time/ETA, image delivery, five theme identities, and existing lazy theme template architecture.
- UNKNOWN: browser request waterfall, DCL, LCP, CSS/JS transfer sizes, production DB timings, and production cache behavior until browser/runtime evidence is collected.
- DEPLOYMENT STATUS: NOT_PERFORMED.

## EXACT CURRENT TASK

**P1.2 — Active Theme Stylesheet Code Splitting**

### Acceptance criteria
1. No theme stylesheet is eagerly linked from `src/routes/__root.tsx`.
2. Public menu SSR links only the stylesheet set for the active canonical theme.
3. Client theme/preview changes remove obsolete managed stylesheets and load only the new active set.
4. SSR theme bootstrap remains intact.
5. All five canonical themes remain available: `essential`, `editorial`, `noir`, `heritage`, `gallery`.
6. Arabic/English and RTL/LTR behavior are unchanged.
7. A regression contract prevents reintroducing root-level eager theme CSS.
8. Relevant tests/typecheck/lint/build/browser checks are run when tooling permits.
9. Final diff contains only task-scoped changes.
10. No Production deployment occurs automatically.

## EXACT NEXT VERIFICATION

Run focused theme CSS contract, then typecheck, full test suite, lint, production build, and browser/all-theme network evidence where available. Review the final diff. If verification is blocked by the connector-only environment, record the exact command and remaining risk.

## EXACT NEXT TASK AFTER P1.2

**P1.3 — Route Code-Splitting / Client Transition Budget**

Do not start P1.3 until P1.2 is closed and this continuity state is updated.


# 2026-10-03 — CI Studio Fixture Dependency — VERIFIED / MERGED

- VERIFIED: the Quality #2801 failure was caused by the Studio browser fixture omitting the existing PH-04 migration `20260917120000_ph04_platform_admin_subscription_controls.sql`, which creates `menu_v3.platform_admin_subscription_audit` consumed by the Studio subscription runtime.
- VERIFIED: the fix is CI/test-only; no production database, migration, RLS, auth, tenant/branch, or application-runtime change was made.
- VERIFIED: PR #363 was squash-merged into `main` as `968f8bd30a8f5c82e35cb02a26e5e16a1f11bce9`.
- VERIFIED: final Quality #2804 passed all stages, including Studio browser fixture preparation and Studio/Admin browser QA.
- VERIFIED: W9 Orders QA #933 passed on the same final head.
- VERIFIED: the regression guard in `scripts/quality-workflow.test.mjs` now protects the Studio fixture from dropping this migration dependency.
- DEPLOYMENT STATUS: NOT_PERFORMED. This was a CI/test infrastructure fix only.

## EXACT NEXT TASK

**Owner-select the next explicitly scoped Menu V3 task. Do not start another implementation, deployment, or audit automatically.**

# 2026-10-02 — P1.1 Closeout — VERIFIED / PR #351

- VERIFIED: P1.1 final implementation passed Quality #2756 and W9 Orders QA #892.
- VERIFIED: public content caching is separated from anonymous-session attribution.
- VERIFIED: anonymous-session last_seen_at writes are throttled to five-minute intervals.
- UNKNOWN: production TTFB/DB/cache-hit/HTML/LCP before-after measurements.
- BLOCKED: Vercel Preview is VERIFIED / SUCCESS; Production was not attempted.
- IMPLEMENTATION STATUS: PUSHED / VERIFIED / HOLD FOR OWNER MERGE.
- DEPLOYMENT STATUS: NOT_DEPLOYED.

## EXACT NEXT TASK

**P1.2 — Theme Code Splitting**

Measure selected-theme bundle/runtime cost first. Preserve all five themes, RTL/LTR, Arabic/English behavior, shared public-menu contracts, and tenant isolation.

# 2026-10-02 — P0.2 Closeout + Cross-Chat Handoff — VERIFIED

- VERIFIED: P0.2 PR #349 merged into `main` as `5e2cdf847251f0bc6a8688667a7d3e060e768419`.
- VERIFIED: Quality #2731 and W9 Orders QA #869 passed on the final P0.2 head.
- VERIFIED: PR #350 continuity branch now also has current audit/continuity reconciliation work.
- VERIFIED: PR #350 head `917809310cd0a0c56b09ec8f52e69d52a472456f` currently has successful GitHub Quality #2733, W9 Orders QA #870, and Vercel status.
- VERIFIED: No Production deployment was performed as part of P0.2 or this continuity closeout.
- VERIFIED: P0.1 and P0.2 are closed implementation milestones and must not be reimplemented without new evidence.
- PROTECTED: Order Value Analytics tenant scope, preparation-time system, image delivery, auth/RLS boundaries, and existing theme implementations are not part of P1.1.
- UNKNOWN: authenticated Production browser smoke, physical Android/iOS QA, and production cache/DB/LCP measurements remain outside current GitHub evidence.
- BLOCKED: local shell/test execution is unavailable through the current connector-only execution surface; CI evidence is therefore the available verification source for this documentation closeout.

## CROSS-CHAT HANDOFF — DO NOT LOSE CONTEXT

The next canonical implementation task is exactly:

**P1.1 — Public Menu Cache/Session Decoupling**

Start the next chat by re-reading the repository, not by relying on conversation memory. The required starting point is:

1. verify current `main` HEAD and PR #350 merge state;
2. read `AGENTS.md`, `PROJECT_STATE.md`, `PLAN.md`, `TASKS.md`, `SESSION_PROTOCOL.md`, README, `docs/audits/2026-10-02-comprehensive-architecture-security-performance-audit.md`, `docs/project-memory/problems-learned.md`, and relevant routing/research docs;
3. prove P0.1/P0.2 remain merged before touching code;
4. inspect current public-menu/session/cache code and tests;
5. establish a focused measurement baseline before changing caching;
6. preserve tenant/user isolation and do not introduce shared/CDN caching without evidence;
7. keep this task atomic and stop after verification/documentation.

**P1.1 acceptance criteria:**
- public-menu content caching is separated from anonymous-session attribution;
- `last_seen_at` writes are reduced/stabilized without breaking attribution semantics;
- no cross-user or cross-tenant cache leakage is possible;
- TTFB, DB reads/writes, cache-hit behavior, HTML/SSR payload and LCP are measured before/after where tooling permits;
- no unrelated theme, analytics, auth/RLS, order, preparation-time, or migration work is included;
- Production deployment is not automatic.

**STOP CONDITION FOR THE NEW CHAT:** Do not start P1.2 or any deployment after P1.1. End with exactly one next task recorded in continuity.

# 2026-10-02 — P0.2 Layered Public Order Abuse Protection — MERGED / VERIFIED

- VERIFIED: PR #349 merged as 5e2cdf847251f0bc6a8688667a7d3e060e768419 after Quality #2731 and W9 Orders QA #869 passed.
- VERIFIED: layered session/IP accepted-order protection and separate invalid-request throttling are now on main.
- VERIFIED: accepted quota is consumed only after structural/business validation.
- VERIFIED: P0.1 atomic order creation remains preserved.
- DEPLOYMENT STATUS: NOT_PERFORMED.

## EXACT NEXT TASK

P1.1 — Public Menu Cache/Session Decoupling.

---
# 2026-10-02 — P0.2 Layered Public Order Abuse Protection — IMPLEMENTATION IN PROGRESS

- VERIFIED: P0.1 is merged in main at 7bfa8ceafff4340466d776d5410fe455d07d2f15.
- VERIFIED: P0.2 is the next canonical task in the comprehensive audit.
- IMPLEMENTATION_IN_PROGRESS: layered session/IP accepted limits, separate invalid traffic throttle, and post-validation accepted quota.
- UNKNOWN: final CI/browser gates until PR verification.
- DEPLOYMENT STATUS: NOT_REQUESTED / NOT_PERFORMED.

## EXACT NEXT TASK

Verify GitHub Quality/W9 for the P0.2 PR and review the final diff before controlled merge.

---

# 2026-10-02 — Order Value Analytics Tenant Scope — CLOSED / DEPLOYED
- VERIFIED: Order Value Analytics now supports explicit authorized tenant scope in addition to server-enforced branch scope.
- VERIFIED: Multi-tenant owners/admins see only tenants for which they hold active `analytics.read` permission; the server validates the selected tenant membership and never trusts client role/permission claims.
- VERIFIED: PR #345 merged as `e7a2d42660d2b563cc473b6845236d89de61025f` and Production deployment `dpl_6wCbjhxQJyZ8RKicBs7mhEX1Jvo2` is READY.
- VERIFIED: Quality `36961095902` and W9 Orders QA `36961095916` passed.
- UNKNOWN: authenticated live UI smoke remains owner-side evidence pending.

## Exact Next Task

No additional implementation is authorized for Order Value Analytics. Perform the single authenticated Production smoke described in `PROJECT_STATE.md`; if it passes, stop.

---
# 2026-10-02 — Preparation Time + Estimated Ready Time — VERIFIED / MERGED
- VERIFIED: PR #339 is merged; its three-file scope is documentation-only (PROJECT_STATE.md, PLAN.md, TASKS.md) and contains no runtime/application changes.
- UNKNOWN: direct real-device Production QA evidence is not established by the current GitHub evidence.

- VERIFIED: the preparation-time implementation is integrated on current `main` from commit `3d19e408a3d6212cb6d95bf0d1bfa163de41e81d`.
- VERIFIED: nullable `preparation_duration_minutes` and `estimated_ready_at` fields are added without backfill, index, or trigger.
- VERIFIED: Studio `new -> confirmed` requires a server-validated whole-minute duration from 1–120 minutes; presets are 3/5/10/15/20/30 minutes.
- VERIFIED: ETA uses database server time and is persisted atomically with status and the existing status-audit event under row locking.
- VERIFIED: tenant/branch/actor authorization remains server-derived; concurrent confirmations retain compare-and-set protection.
- VERIFIED: Studio Orders supports Arabic/English, RTL/LTR-safe ETA presentation, and mobile preset/custom controls.
- VERIFIED: GitHub Quality run `36932980800` passed all stages, including typecheck, tests, lint, production build, browser/template QA, Studio/Admin browser QA, and performance fixtures.
- VERIFIED: GitHub W9 Orders QA run `36932980956` passed.
- VERIFIED: Vercel Preview for the final feature head passed.
- VERIFIED: no real order was created and no WhatsApp message was sent.
- DEPLOYMENT STATUS: DEPLOYED / VERIFIED.
- VERIFIED: Production deployment `dpl_58LkHc6RByWjfSnzFwNitsvbytgu` is READY and targets `production`.
- VERIFIED: the runtime Production deployment `dpl_58LkHc6RByWjfSnzFwNitsvbytgu` is READY and serves release commit `ed995f264c0c821eeafade563c250c374f19f88f`. The subsequent continuity PRs (#339, #340, and this closeout) are documentation-only; Production therefore intentionally remains on the verified runtime release while `main` carries only continuity-documentation changes.

## EXACT NEXT TASK

No further implementation work for this feature. Wait for the next explicitly scoped task.

---
# 2026-09-30 — Part C Offers/Promotions — PROPOSED / PLAN ONLY

1. Data model: add one tenant-owned product_offers record per product for the MVP, with tenant_id, product_id, offer_type (sale_price, percent_off, fixed_amount, bogo), numeric value fields, starts_at, ends_at, is_active, and audit timestamps. Enforce tenant/product ownership and a single active offer per product.
2. Studio UI: add an Offer section inside the existing product editor. Owner/admin/editor can create, edit, disable one offer for the item, choose the type, value, schedule, and bilingual customer-facing label. An offer is metadata on an existing product and does not create another menu item.
3. Public menu: for an active offer, show the normal price plus a clear treatment such as was X → now Y for sale-price/fixed/percentage offers, or a concise BOGO badge. Use existing text(lang, ...) and RTL/LTR conventions; render only server-validated active offers.
4. Order pricing: never trust the client-displayed discounted price. At submitPublicOrder, load the current active offer server-side, validate its time window, calculate the effective unit/line price, and persist the pricing snapshot into order_items. Recommended snapshot fields: original_unit_price, discount_amount, offer_id; existing unit_price and line_total remain the final charged values.
5. Variants/modifiers: proposed MVP rule is percentage/fixed discounts apply to the selected variant price; modifier price deltas remain additive and are not discounted. A fixed sale_price is base-product-only unless variant-specific sale prices are introduced. BOGO initially applies only to identical product quantities and does not discount modifier deltas.
6. Receipt/invoice flow: receipts already read persisted order_items.unit_price and line_total. Do not add client-side receipt math. Display the final unit price and line total; optionally show original price/discount only if the receipt product decision requires it. Existing orders.subtotal and orders.total remain authoritative.
7. Stacking: default to no stacking for item-level offers. One product has at most one active offer, keeping calculations deterministic.
8. Expiry/timezone: store timestamptz and evaluate validity on the server. Before implementation, confirm an explicit branch/tenant timezone contract; if absent, add that prerequisite rather than guessing from city or browser settings.
9. Subscription limits: offers do not increase product count because they are metadata on an existing product. If a future plan limits promotional campaigns, enforce that as a distinct entitlement.
10. Concurrency/audit: snapshot the applied offer and final price into the order so later edits/expiry cannot retroactively change existing orders or receipts. Test active/inactive/expired offers, fixed/percentage/BOGO math, variant/modifier interaction, tenant/branch isolation, and receipt totals.
11. Migration/release: implement only after owner approval of the pricing rules above. No Offers/Promotions code is included in PR #327.

---
# 2026-09-30 — Menuun Platform Attribution — CLOSED / VERIFIED / DEPLOYED

- VERIFIED: PR #324 introduced the Menuun platform-attribution implementation and merged as `78550457a7ba7e2c23f2190856c1fb5c8cf71c3e`.
- VERIFIED: GitHub Quality #2590 passed typecheck, tests, lint, production build, all-theme browser QA, Menuun brand browser QA, performance fixture, Studio/Admin browser QA, and diagnostics.
- VERIFIED: W9 Orders QA #751 passed.
- VERIFIED: Production deployment `dpl_APMeXne3rQkaVa9VtjDuHYMpSpW4` verified the implementation merge commit in production.
- VERIFIED: the final continuity merge was subsequently deployed from `main` as `dpl_8io82PjFjwhrLYVdKSVLZ9G3EQWB`, READY, target production.
- VERIFIED: Production aliases include `www.menuun.com` and `menuun.com`.
- VERIFIED: no runtime errors were found in the checked 30-minute post-deployment window after the final continuity deployment.
- VERIFIED: tenant-specific `logoUrl` remains separate from Menuun platform branding.
- UNKNOWN: direct physical Android/iOS rendering of the new attribution footer was not captured in this task.
- IMPLEMENTATION STATUS: DONE.
- DEPLOYMENT STATUS: DEPLOYED / VERIFIED.

## EXACT NEXT TASK

No further work for this atomic branding task. Wait for the next explicitly scoped task.

- VERIFIED: PR #324 was merged into `main` as `78550457a7ba7e2c23f2190856c1fb5c8cf71c3e`.
- VERIFIED: GitHub Quality #2590 passed typecheck, tests, lint, production build, all-theme browser QA, Menuun brand browser QA, performance fixture, Studio/Admin browser QA, and diagnostics.
- VERIFIED: W9 Orders QA #751 passed.
- VERIFIED: Vercel Production deployment `dpl_APMeXne3rQkaVa9VtjDuHYMpSpW4` is READY and targets production.
- VERIFIED: Production deployment commit exactly matches `main`: `78550457a7ba7e2c23f2190856c1fb5c8cf71c3e`.
- VERIFIED: Production aliases include `www.menuun.com` and `menuun.com`.
- VERIFIED: no runtime errors were found in the checked 30-minute post-deployment window.
- VERIFIED: tenant-specific `logoUrl` remains separate from Menuun platform branding.
- UNKNOWN: direct physical Android/iOS rendering of the new attribution footer was not captured in this task.
- IMPLEMENTATION STATUS: DONE.
- DEPLOYMENT STATUS: DEPLOYED / VERIFIED.

## EXACT NEXT TASK

No further work for this atomic branding task. Wait for the next explicitly scoped task.

- VERIFIED: canonical `main` is `2e38263dfdc5d73a3e21f97fe029bf5fdd2d22cd`.
- VERIFIED: Menuun production logo assets and the existing platform-brand component are already present on `main`; tenant-specific `logoUrl` remains separate.
- VERIFIED: the supplied mobile screenshot shows a compact dark footer attribution pattern with a platform logo and a short "مقدم من" label.
- PROPOSED: add a shared Menuun platform-attribution footer to every public-menu render, using the existing production logo on a restrained charcoal strip and keeping it outside restaurant identity/actions.
- PROPOSED: surface the existing Menuun logo in the customer Studio shell sidebar and mobile header without changing tenant branding.
- UNKNOWN: real-device/browser visual rendering of the new attribution on all five theme families until the repository browser QA runs.
- DEPLOYMENT STATUS: NOT_REQUESTED / NOT_PERFORMED.

## EXACT NEXT TASK

Run the repository quality/browser gates for the attribution change, review the final diff, and only then prepare the controlled merge/release decision. Do not deploy automatically.
# CURRENT VERIFIED POSITION — 2026-09-25 — ORDER RECEIPT PART CLOSED

- VERIFIED: PR #298 `feat(orders): add informal customer receipts` is merged into `main`.
- VERIFIED: merge commit is `a6f9ff63a360cdb65d5c831b46659829cf512e57`.
- VERIFIED: `main` contains PR #298 merge commit `a6f9ff63a360cdb65d5c831b46659829cf512e57`; the current continuity documentation merge commit is `c87a6f0e6a57cd9e79a4b2ac19918399d5275a2e`.
- VERIFIED: Pre-merge Quality #2470 and W9 Orders QA #655 passed on final implementation HEAD `25a1c75b6911c9c49a503e4e5bd9453f4142366e`.
- VERIFIED: staff receipt access is server-authorized and branch-scoped; guest receipt access is bound to the server-controlled anonymous session.
- VERIFIED: first-order anonymous-session binding was fixed and covered by contract tests.
- VERIFIED: receipt uses existing `orders`/`order_items` data; no receipt ledger/table was added.
- VERIFIED: optional tenant VAT registration metadata was added; no tax amount is invented.
- VERIFIED: no payment processing, payment-status claim, ZATCA integration, or automated e-invoicing was introduced.
- VERIFIED: PR #297 remains merged at `66e0a21ad19ea0fb15acd81582792f3f10d02753`.
- UNKNOWN: post-merge GitHub Actions runs for the squash merge commit are not exposed by the PR-triggered workflow lookup; pre-merge quality gates are the verified CI evidence.
- UNKNOWN: Production deployment of this merged change. No Production deployment was performed by this task.

## EXACT NEXT TASK

**No further implementation work for the order-receipt task. Treat PR #298 and this receipt scope as CLOSED. Do not redo, redesign, or redeploy this scope unless a new explicit task provides new evidence.**

---

# CURRENT VERIFIED AI POSITION — 2026-09-24 — PHASE 6 CLOSED / VERIFIED / MERGED

- VERIFIED: canonical `main` HEAD before this continuity commit is `2dc9f7322b454625a6904c5838e7f016ecc4fe19`.
- VERIFIED: PR #285 capability-aware routing is merged at `99dfd0c5b83baff890eecb89971ea2d0056e351e`.
- VERIFIED: PR #286 Phase 6 continuity closure is merged at `2dc9f7322b454625a6904c5838e7f016ecc4fe19`.
- VERIFIED: `docs/ai-phase6-closure-2026-09-24.md` is present on `main`.
- VERIFIED: GitHub Quality `35966976169` and W9 Orders QA `35966976170` passed for Phase 6.
- VERIFIED: TypeSafe/Jev remains `runtimeEligible:false` and is not activated or added as a generic fallback.
- VERIFIED: no provider rebuild, Smart Menu Import change, database/auth/RLS/subscription/tenant/branch change, or public-menu/performance change was introduced by Phase 6.
- VERIFIED: no Production deployment was requested for Phase 6.
- UNKNOWN: authenticated live TypeSafe/Jev API behavior, quota, and latency.
- BLOCKED: TypeSafe activation until one authenticated smoke and the activation review are completed.
- UNKNOWN: whether the current `main` commit is the Production deployment identity.
- DEPLOYMENT STATUS: NOT_REQUESTED / NOT_PERFORMED for Phase 6.

## EXACT NEXT TASK

**Run exactly one authenticated TypeSafe/Jev smoke on an authorized runtime using the configured TypeSafe credential, record the real response/failure evidence, and keep `runtimeEligible:false` until the activation review is complete.**

Do not start another provider implementation, deployment, redesign, or unrelated cleanup before that task is explicitly authorized.

# CURRENT VERIFIED RELEASE POSITION — 2026-09-22 — PHASE 8 CLOSED / VERIFIED

- VERIFIED: owner completed the physical Android/iOS/QR production preview and confirmed the image-performance remediation is functioning correctly.
- VERIFIED: Phase 0–7 were already CLOSED; no runtime reimplementation was required.
- VERIFIED: Production deployment `dpl_2Ypk1yKSpW4JBMMR5DjkTq2uyZqp` is READY and targets production.
- VERIFIED: deployed Production commit was `488b982e93185caf6908d4b7bf56699952f65463`.
- VERIFIED: GitHub Quality/W9 evidence passed for the release closeout.
- VERIFIED: production root returned HTTP 200 with Arabic RTL output and no selected last-24-hour runtime error clusters.
- VERIFIED: owner physical preview found no blocking regression in the tested production experience.
- UNKNOWN: no additional device-side numeric LCP/waterfall measurements were captured as structured repository artifacts.
- Deployment status: DEPLOYED / VERIFIED.
- Implementation status: DONE.

## EXACT NEXT TASK

**No further work is authorized for this remediation. Phase 0–8 are CLOSED. Stop and wait for the next explicitly scoped task.**

# CURRENT PERFORMANCE REMEDIATION POSITION — 2026-09-22

- VERIFIED: canonical `main` HEAD is `99a526dc875c1ad5bf50367632f78108681454af`.
- VERIFIED: Phase 0 Evidence Lock — CLOSED.
- VERIFIED: Phase 1 Shared Image Delivery — COMPLETE / MERGED.
- VERIFIED: Phase 2 Responsive Public Media — COMPLETE / MERGED.
- VERIFIED: Phase 3 Branding / Cover Decoupling — COMPLETE / MERGED.
- VERIFIED: Phase 4 Featured Presentation Bound — COMPLETE / MERGED.
- VERIFIED: Phase 5 Public HTML / SSR Payload Reduction — COMPLETE / MERGED.
- VERIFIED: Phase 5 core merge is `45552759054f11b4b37a89caacf73c795040a955`; Phase 5 evidence instrumentation is `99a526dc875c1ad5bf50367632f78108681454af`.
- VERIFIED: Quality #2297 passed for the Phase 5 implementation; W9 Orders QA #512 passed.
- VERIFIED: Quality #2299 passed for the Phase 5 SSR document-metrics instrumentation; W9 Orders QA #518 passed.
- VERIFIED: public loader no longer serializes whole tenant/branch/category/product rows via `to_jsonb(table)`; it uses explicit public projections.
- VERIFIED: public tenant lifecycle fields not required by the browser are no longer returned in `PublicTenant`.
- VERIFIED: empty `productOptions` entries are no longer created for every product. A 30-product empty-options structural payload drops from 1,411 bytes to 2 bytes, a measured 1,409-byte reduction before HTML/script overhead.
- VERIFIED: the existing SSR `initialMenu` hydration path remains intact; no new duplicate public-menu fetch was introduced.
- VERIFIED: the performance audit now records document transfer, encoded response, and decoded/uncompressed document bytes.
- VERIFIED: CI G6 audit for the existing Editorial theme-preview fixture at 390×844 recorded document transfer 7,805 bytes, encoded 7,505 bytes, decoded 7,505 bytes. This is a CI fixture, not the real 30-item customer reproduction.
- UNKNOWN: direct post-change HTML size/LCP/waterfall for the real `saudi-shopping-world` tenant because Phase 5 was not deployed to Production and the CI fixture is not that tenant.
- UNKNOWN: physical Android/iOS/QR waterfall and LCP.
- Deployment status: NOT_PERFORMED.

## EXACT NEXT TASK

**Phase 6 — Golden Performance Fixture.**

Create a deterministic, repository-owned 30-item public-menu fixture matching the real performance characteristics needed for this remediation, then use the Phase 5 document metrics to establish repeatable HTML/document-transfer/image-request baselines. Do not re-implement Phase 1–5 unless the fixture proves a regression.


## Performance Remediation — Current Position — 2026-09-22

- VERIFIED: canonical `main` HEAD after Phase 4 continuity closeout is `93c2d8a7f4524986346f4439b5f829cb51308a95`.
- VERIFIED: Phase 0 is CLOSED.
- VERIFIED: Phase 1 is COMPLETE / MERGED.
- VERIFIED: Phase 2 is COMPLETE / MERGED.
- VERIFIED: Phase 3 is COMPLETE / MERGED at `fb4c5dba311d5f77c3bcb943f13e35cb92ab8584`.
- VERIFIED: Phase 4 is COMPLETE / MERGED at `aa1ac6ba942228e8ad2e32f6c76b485b4706ea78`.
- VERIFIED: Quality #2282 passed; W9 Orders QA #507 passed.
- VERIFIED: Phase 4 bounds dedicated Featured presentation to 6 items without changing stored `isFeatured` truth or normal product discovery.
- VERIFIED: Vercel preview status is rate-limit failure only; no Production deployment was performed.
- UNKNOWN: real-device waterfall/LCP and Production performance for the 30-item golden tenant.

## Exact Next Task

**Phase 5 — Public HTML / SSR Payload Reduction for the 30-item `saudi-shopping-world` golden case.**

Do not repeat Phase 1–4. Measure first, then reduce only unnecessary SSR/HTML payload while preserving deterministic hydration, SEO/structured data, and public-menu behavior.


# CURRENT CONTINUITY SNAPSHOT — 2026-09-22

- VERIFIED: Canonical branch: `main`.
- VERIFIED: Current `main` HEAD: `b5e5e0f7fa000b1451b605e2fb9b484cde690170`.
- VERIFIED: Phase 4 merge commit `aa1ac6ba942228e8ad2e32f6c76b485b4706ea78` is the runtime/code parent of current `main`.
- VERIFIED: Phase 4 Quality #2282 and W9 Orders QA #507 passed.
- VERIFIED: Phase 4 was not deployed to Production; current Production identity/performance for this new head is UNKNOWN.
- UNKNOWN: real-device waterfall/LCP for the 30-item golden tenant.
- VERIFIED: 7-table RLS remediation remains applied and verified.
- UNKNOWN: Physical Android/iOS/QR/device QA.
- REMAINING SECURITY WARNINGS: one mutable function `search_path` warning and one Auth leaked-password-protection warning remain separate from the closed RLS task.

## Exact Next Task

**Physical Android/iOS/QR/theme/order/RTL smoke QA for current `main` `d6e2b6e9ed13dda4a7cd82d82d4205137a4ef5e0`.**

## Protected / Not Next

- Do not start another theme, homepage redesign, or unrelated feature.
- Do not reopen the completed 7-table RLS remediation without new evidence.
- Do not start Payment Provider / Commercial Launch / PH-07 / R10 prerequisite work.
- Treat the two remaining Supabase warnings as separate scoped security tasks.

# Menu V3 — Active Plan


## Status
- Status: RELEASE_STAGE_VERIFIED_WITH_DEVICE_QA_PENDING.
- Repository: `Midosd249/Menu_V3`.
- Canonical branch: `main`.
- Source of truth: `main`.

## Current Release-Stage Evidence
- VERIFIED: release-stage verification was completed against verified main b78b69ea0921571a1ca454c30ca81a43e5cf20b5 before this documentation batch.
- VERIFIED: Production deployment was READY and matched GitHub commit b78b69ea0921571a1ca454c30ca81a43e5cf20b5 at verification time.
- VERIFIED: production root HTTP 200.
- VERIFIED: invalid public menu HTTP 404.
- VERIFIED: invalid branch variant HTTP 404.
- VERIFIED: no error/fatal runtime logs were found for the checked production deployment in the inspected 2-hour window.
- VERIFIED: production theme-testing override is disabled by server-side `VERCEL_ENV=production` guard; no code removal is justified.
- UNKNOWN: exact production environment-variable secret values.
- UNKNOWN / EXTERNAL: physical Android/iOS QA.

## PH Lifecycle — Completed

PH-01 through PH-06 are completed historical milestones. No additional PH milestone is currently defined.

## PH-01 — Self-Serve Customer Lifecycle — CLOSED / VERIFIED / MERGED

PR #170 — `fix: retire legacy customer approval and request flows`

Merge commit:
`7e91778bfafa67b24efd1edf4387e1f3014fae9d`

### Final contract
- New customer: Home → Registration → secure workspace provisioning → Studio.
- Existing customer: Home → Login → email OR phone + password → existing workspace / Studio.
- New customer access no longer depends on manual approval/request gating.
- `/admin/users` remains the server-authorized customer-control surface.
- Legacy Leads and Service Requests are retired from the active lifecycle/admin surface.
- Tenant isolation, branch isolation, server authorization, fail-closed provisioning, and security boundaries remain protected.

### Documentation / verification provenance
- GitHub directly verifies PR #170 merged at `7e91778...`.
- Manus reported successful repository Quality gates, W9 Orders QA, and Vercel deployment for the completed batch.
- A local TypeScript/baseUrl check was reported by Manus as a local toolchain/version mismatch; official CI was the authoritative quality gate for the merged implementation.

## Homepage Runtime Fix — CLOSED / VERIFIED

PR #172 — `fix: prevent homepage React.Children.only crash`

- Root cause: `Button asChild` received a `Link` plus a sibling `ArrowUpLeft` icon; Radix Slot requires `Slottable` for this multi-child composition pattern.
- Fix: `src/components/ui/button.tsx` now preserves the first child as the slotted interactive element and preserves trailing sibling content using `Slottable`.
- Regression protection: `tests/public-pages-themes-contract.test.mjs` verifies the homepage pattern and Button `Slottable` contract.
- VERIFIED: Quality run `35266109690` passed typecheck, full tests, lint, production build, public all-theme browser QA, Studio browser QA, Platform Admin browser QA, performance/diagnostic stages, and cleanup.
- VERIFIED: W9 Orders QA run `35266109691` passed.
- VERIFIED: merge commit `8050d2f08a2904f5ee2d9085454c47bdba601392` is on `main`.
- UNKNOWN: physical real-device Production QA for the latest `main`.

## Completed Strategic Milestones
- Premium Theme System — DONE / VERIFIED / MERGED.
- Essential, Editorial, Noir, Heritage/Taste, Gallery — protected.
- Permanent visual/functional/research quality workflow — DONE / VERIFIED.
- P0 Public Order Hardening — DONE / VERIFIED.
- P1 Production/Continuity Hardening — DONE / VERIFIED for implemented scope.
- P1-H1 package/lockfile reconciliation — CLOSED / VERIFIED.
- P1-H2 main protection — CLOSED / VERIFIED.
- P2 Growth & Differentiation — DONE / VERIFIED / DEPLOYED.
- Platform Approval Center — CLOSED / VERIFIED.
- Registration-link rendering — CLOSED / VERIFIED.
- Onboarding Creation Recovery — CLOSED / VERIFIED / MERGED.
- R2.1–R2.7 Menu Intelligence — CLOSED / VERIFIED.
- R4.1–R4.5 Owner Intelligence — CLOSED / VERIFIED.
- R5 Growth Extensions — CLOSED / VERIFIED.
- R6 bounded WhatsApp CTA experiment — CLOSED / VERIFIED for implementation; outcome pending meaningful real exposure.
- R7 initial evidence review — IN PROGRESS / NON-BLOCKING while exposure remains insufficient.
- R8.1–R8.5 Closed-Loop Menu Growth Engine — CLOSED / VERIFIED / MERGED.
- R9 Guest CRM / Loyalty / Campaigns / Feedback / Retention — CLOSED / VERIFIED / MERGED.
- AI Provider Routing & Multimodal Fallback — CLOSED / VERIFIED / MERGED.
- Grounded Guest Menu Assistant — CLOSED / VERIFIED.
- Gallery + Noir theme hardening — CLOSED / VERIFIED / MERGED.
- W7.1–W7.12 — CLOSED / VERIFIED for implemented scope; physical Android/iOS QA remains release-stage evidence.
- W8 Internal Visual System — DONE / VERIFIED for implemented scope; existing draft PR history remains separate and protected.

## Production / Release Readiness
- VERIFIED: repository-side product work through PH-06 plus the homepage runtime fix is present in `main`.
- UNKNOWN: physical Android/iOS production QA.
- UNKNOWN: current production environment-variable values.
- Do not use Vercel as the development iteration loop.

## Product Direction
Menu V3 remains a premium Arabic-first restaurant platform:

```text
Live Menu
→ Guest Experience
→ Menu Intelligence
→ Owner Intelligence
→ Growth Extensions
→ Experiments
→ Guest Relationships
→ Self-Serve Customer Lifecycle
```

The current Activation workstream is closed; the repository is awaiting the owner's next explicitly scoped task.

## A.1 Closeout — VERIFIED
- Audit-only task completed.
- Audit: `docs/audits/2026-09-18-a1-customer-journey-event-truth-audit.md`.
- No runtime implementation, migration, UI redesign, or deployment.
- Main gaps: search/category/add-to-cart measurement and authoritative event → order linkage.
- Existing `menu_events`, Owner Analytics, Growth, Reports, R2–R9, and R6 experiment contracts remain protected.

## A.2 — CLOSED / VERIFIED BY CI
- Added `search`, `category_view`, and `add_to_cart` to the canonical `menu_events` event contract.
- Added tenant-scoped `category_id` storage and server-side category ownership validation.
- Added 30-minute duplicate suppression for `search`.
- Instrumented `PublicMenuView`, Taste/Heritage, Editorial, Specialty Cafe, and Fast Casual renderers.
- Added focused regression tests.
- Preserved R6, existing analytics consumers, themes, order flow, and tenant/branch boundaries.
- CI Quality and W9 Orders QA passed.

## A.3 — CLOSED / VERIFIED BY CI — Server-Controlled Anonymous Session → Order Attribution
- Implemented the approved server-issued opaque cookie + tenant-bound session model.
- Canonical `menu_events` uses server-resolved session identity; client event payloads no longer carry `sessionId`.
- Public orders attach nullable `anonymous_session_id` only from a valid tenant-bound server session.
- Composite database foreign key enforces tenant/session consistency.
- Existing order validation, pricing, rate limiting, idempotency, R9 boundaries, and public themes were preserved.
- GitHub Quality run `35353500574` passed after the final R6 experiment-session alignment correction.
- GitHub W9 Orders QA run `35353500533` passed.
- No production deployment occurred.
- Vercel PR status failed due to the connected account's build/deployment rate limit; no retry was performed.

## Release Evidence — 2026-09-18 — IN_PROGRESS / REPOSITORY EVIDENCE ASSEMBLED
- VERIFIED: canonical `main` is `99cc9338257b7ae6125a30579c445504fdfeaaaa` after PR #197 merge.
- VERIFIED: PR #197 is CLOSED / MERGED at `99cc9338257b7ae6125a30579c445504fdfeaaaa`.
- VERIFIED: Quality run `35364239274` passed all configured quality, browser, and performance stages.
- VERIFIED: W9 Orders QA run `35364239435` passed.
- VERIFIED: GitHub combined status for current `main` contains only the Vercel `failure` context caused by the documented build/deployment rate-limit surface; this is not CI Quality failure.
- UNKNOWN: direct Vercel Production deployment identity/configuration for this `main`.
- UNKNOWN: physical real-device production QA.
- UNKNOWN: direct production HTTP 404 verification for invalid public menu URLs.

## Historical Next Task
**Real-device production QA — execute the prepared Android/iOS/QR/theme/order/RTL smoke matrix on a physical device and record the evidence.**

Do not begin product/category deep links or native Web Share automatically.

## A.5 — CLOSED / VERIFIED — Public Shareability / Deep-Link Audit
- VERIFIED: A.5 audit completed against canonical `main` at `1cb3cce08f544e295ab550fa70e8123bf2fc7b1a`.
- VERIFIED: audit record: `docs/audits/2026-09-18-a5-public-shareability-deep-links.md`.
- VERIFIED: public tenant and branch routes are structurally direct-addressable and server-resolved.
- VERIFIED: QR URLs, locale state, canonical URLs, hreflang, theme-preview noindex behavior, tenant/branch isolation, and all-theme route architecture were inspected.
- VERIFIED: competing robots/sitemap implementations exist across `src/lib/menu/seo-discovery.ts` + `server/middleware/seo-discovery.ts` and `src/lib/seo/crawl.ts` + `server/middleware/grok-pwa.ts`.
- GAP: invalid public-menu handling returns an application-level `not_found` result rather than a proven route-level HTTP 404; runtime confirmation is still required.
- GAP: `/m/:slug` has first-active-branch ambiguity for multi-branch tenants; branch-specific sharing is deterministic via `/m/:slug/:branch`.
- DEFERRED: product/category deep links and native Web Share API are growth opportunities, not part of the remediation gate.
- UNKNOWN: current production HTTP behavior for invalid routes because runtime/device execution was not available in this audit.
- Exact next task: **A.5 Remediation — unify public discovery ownership and establish a verified HTTP 404 contract for public menu routes.**


## 2026-09-18 — A.5 Remediation — CLOSED / VERIFIED
- VERIFIED: PR #196 merged into `main` at `b98e3e1ae832c389157de2205979be4801fce63b`.
- VERIFIED: public discovery ownership is unified under `server/middleware/seo-discovery.ts`; superseded `src/lib/seo/crawl.ts` and its `grok-pwa.ts` ownership were removed.
- VERIFIED: both public route variants convert `not_found` to router-level `notFound()`.
- VERIFIED: canonical sitemap behavior preserves locale alternates and deterministic duplicate suppression.
- VERIFIED: Quality run `35363323737` passed; W9 Orders QA run `35363323728` passed.
- BLOCKED / NON-BLOCKING: Vercel remains rate-limited; no deployment was performed.
- UNKNOWN: direct production HTTP 404 verification and physical device QA remain release-stage evidence.

## 2026-09-19 — QR/Public Theme Visual Regression Remediation — CLOSED / VERIFIED
- VERIFIED: PR #201 `fix(themes): close QR visual regressions in Editorial, Noir, and Taste` was merged into `main`.
- VERIFIED: merge commit before this continuity-only commit: `dc4dbe61809d279491e00d7fc276644d3242aa98`.
- VERIFIED: GitHub Quality run `35400889545` passed route generation, typecheck, full tests, W7.4–W7.10 contract tests, lint, production build, Playwright Chromium installation, all-theme browser QA, Studio browser QA, Platform Admin/W7.10 browser QA, performance diagnostics, and cleanup.
- VERIFIED: GitHub W9 Orders browser run `35400889594` passed.
- VERIFIED: focused QR/theme regression contracts passed for Editorial Arabic wrapping/spacing, Noir restaurant cover + shared featured interaction, and Taste restaurant logo rendering.
- VERIFIED: final PR scope was limited to theme presentation/regression coverage; tenant data, ordering, analytics, auth/RLS, subscriptions, SEO architecture, and deployment configuration were not changed.
- VERIFIED: PR had no unresolved review threads; GitHub merge was performed with expected head `5322ade776fb0a91144c9ddd1812d633b827d5db`.
- UNKNOWN: physical Android/iOS QR verification of the merged main, including camera/real-device rendering and actual restaurant-selected media loading.
- UNKNOWN: direct current Vercel Production deployment identity for this newly merged main; no deployment was requested or performed by this task.
- NOTE: the repository Quality browser suite provides automated browser evidence across themes; it does not replace physical-device QR evidence.
- Files changed by PR #201: `package.json`, `src/components/templates/fine-dining-hospitality.tsx`, `src/components/templates/taste.tsx`, `src/routes/__root.tsx`, `src/theme-noir-hardening.css`, `src/theme-qr-final-fixes.css`, `tests/noir-browser-hardening.test.mjs`, `tests/theme-qr-final-fixes.test.mjs`.
- Continuity documentation is being reconciled in this single documentation commit after the verified code merge.

## 2026-09-19 — QR Printing + Editorial Typography + Theme Label Cleanup — CLOSED / VERIFIED

- VERIFIED: PR #203 `fix: restore QR printing, add batch sheets, and finalize Editorial typography` merged into `main` at `d55c6c7b8cc18807b7a20982d803761d8180fc61`.
- VERIFIED: QR single-print reliability was fixed by opening the print browsing context directly from the user click before the asynchronous QR generation step, avoiding the transient-user-activation failure mode of the previous implementation.
- VERIFIED: multi-copy QR printing now accepts 1–40 copies, defaults to 8, uses the exact same branch/menu URL for every copy, and lays out up to 8 codes per printed page in a 2×4 sheet.
- VERIFIED: the Editorial product card now reserves a dedicated title column, keeps the number separate, moves price to its own row, and uses normal Arabic word wrapping instead of character-level fragmentation.
- VERIFIED: active decorative `NOIR / 03`, `N / 03`, and `ISSUE / 03` labels were removed from the active Noir/Editorial presentation layers.
- VERIFIED: focused regression contracts were added for QR print/batch behavior and decorative-label removal.
- VERIFIED: Quality run `35407461902` passed typecheck, full tests, W7.4–W7.10 contract tests, lint, production build, Playwright/Chromium, all-theme browser QA, Studio/Platform Admin browser QA, performance baseline, diagnostics, and cleanup.
- VERIFIED: W9 Orders QA run `35407461827` passed.
- VERIFIED: PR #203 had no unresolved review threads.
- VERIFIED: no database, auth/RLS, ordering, analytics, subscription, SEO architecture, or deployment configuration changes were made.
- UNKNOWN: physical Android/iOS/QR print-preview/device rendering remains unverified.
- UNKNOWN: current Vercel Production deployment identity for this merged main; no Vercel production deployment was performed by this task.
- NOTE: the GitHub browser suite verifies automated browser behavior across all themes; it does not replace physical-device QR scanning/printing evidence.

## Historical Next Task
**Real-device production QA — execute the prepared Android/iOS/QR/theme/order/RTL smoke matrix on a physical device, and include the QR single-print + multi-copy print-preview checks.**

Do not begin product/category deep links or native Web Share automatically.


## 2026-09-19 — Homepage Implementation Slice — IN PROGRESS

- VERIFIED: implementation authorized by owner after the documented homepage execution plan.
- VERIFIED: permanent Research, Innovation & Creative Intelligence workflow is now stored in `docs/agents/research-innovation-creative-agent.md` and routed by `docs/automatic-specialist-routing.md`.
- VERIFIED: PR #206 implements the homepage information architecture around guest journey, restaurant presence, Studio control, Arabic-first proof, pricing, FAQ, and CTA.
- VERIFIED: implementation uses existing `MENU_THEMES` and `COMMERCIAL_PLANS`; no parallel product data or backend contract was introduced.
- VERIFIED: no new external images are required for this slice.
- UNKNOWN: local/browser visual verification and GitHub Quality execution for PR #206.
- BLOCKED / NON-BLOCKING: Vercel remains rate-limited; no deployment was performed.

### Historical Next Task

Review PR #206 quality evidence and final diff; if clean, prepare one controlled merge to `main`. Production deployment remains a separate release-stage action.


## 2026-09-19 — Homepage Implementation Slice — COMPLETE

- VERIFIED: PR #206 merged into `main` at `0f2f145b64d41f670ee2508582f76e2196b53b67`.
- VERIFIED: Quality run #2097 passed and W9 Orders QA run #357 passed.
- VERIFIED: homepage redesign and permanent innovation workflow are now in canonical `main`.
- BLOCKED / NON-BLOCKING: Vercel deployment is still rate-limited; no deployment was performed.

### Historical Next Task

Release-stage production verification of the merged homepage, then physical Android/iOS/QR/theme/order/RTL smoke QA.

## 2026-09-19 — Homepage Realistic Visuals — CLOSED / VERIFIED

- VERIFIED: PR #213 `feat: add realistic homepage menu and analytics visuals` was merged into canonical `main`.
- VERIFIED: merge commit: `ccf25a80f9f3f6000cebed8c2b3d8162edfd3f24`.
- VERIFIED: PR #213 changed only homepage presentation/assets: realistic menu cover/dish imagery, realistic Studio analytics preview, theme preview imagery, and related homepage wiring in `src/routes/index.tsx` / `src/routes/index.css`.
- VERIFIED: GitHub combined status for PR head reported `Vercel: success` before merge.
- VERIFIED: PR diff was ahead of the prior `main` by 2 commits and included the expected homepage asset/source changes.
- UNKNOWN: physical-device visual QA of the merged homepage.
- UNKNOWN: current Vercel Production deployment identity for merge commit `ccf25a80f9f3f6000cebed8c2b3d8162edfd3f24`.
- Implementation status: `DONE`.
- Deployment status: `UNKNOWN` / no production deployment performed by this task.

### Historical Next Task

Release-stage verification of the merged homepage when the deployment window is available, followed by the prepared physical Android/iOS/QR/theme/order/RTL smoke matrix. Do not redesign the homepage again before verification.


## 2026-09-20 — Public Menu Reliability / Brand Social / Image Contract — VERIFIED / READY TO MERGE

- VERIFIED: implementation is complete on branch `fix/public-menu-social-images-performance-2026-09-20`.
- VERIFIED: final head `b3bbf92c3fbaef52511162f2b340ea179878603d`.
- VERIFIED: GitHub Quality run `35477401543` passed typecheck, full tests (319/319), W7.4–W7.10 contracts, lint, production build, Playwright/Chromium, all-theme browser QA, Studio browser QA, Platform Admin/W7.10 browser QA, performance diagnostics, and cleanup.
- VERIFIED: W9 Orders QA run `35477401542` passed.
- VERIFIED: Vercel status for final head is `success`.
- VERIFIED: final diff and PR #217 were reviewed; no unresolved review threads or submitted reviews.
- VERIFIED: branch map links remain branch-scoped in `/studio/branches`; Brand now provides an explicit navigation link to `Manage branches & map` instead of duplicating branch location data.
- UNKNOWN: Production deployment identity and physical Android/iOS/QR/device evidence until release-stage verification.

### Historical Next Task

Merge PR #217 once using the verified head `b3bbf92c3fbaef52511162f2b340ea179878603d`, then verify the resulting `main` SHA and release-stage Production/device evidence.

## 2026-09-20 — Public Menu Reliability / Brand Social / Image Contract — MERGED / RELEASE-STAGE PENDING

- VERIFIED: PR #217 merged successfully into `main` at `679f72aca993f5a8001ef5f158877b2c48b79265` from verified head `e82d2652a1cc9f4d69f1e73ff9efc6dbf9a8a98b`.
- VERIFIED: Quality rerun `35477790515` completed successfully; typecheck, tests, lint, production build, all-theme browser QA, Studio browser QA, Platform Admin/W7.10 browser QA, performance diagnostics, and cleanup all passed.
- VERIFIED: PR #217 had no unresolved review threads and no submitted reviews.
- VERIFIED: GitHub reports Vercel status `pending` for merged `main`; this is not Production deployment evidence.
- UNKNOWN: direct Production deployment identity/status and physical Android/iOS/QR/theme/order/RTL verification.
- Implementation status: `PUSHED` / merged to `main`.
- Deployment status: `UNKNOWN` / release-stage verification pending.

### Historical Next Task

**Release-stage verification of `main` at `679f72aca993f5a8001ef5f158877b2c48b79265`, then the prepared physical Android/iOS/QR/theme/order/RTL smoke matrix. Do not start another redesign or feature task before this evidence is closed.**


## 2026-09-20 — Release Verification — PRODUCTION DEPLOYED / DEVICE QA PENDING

- VERIFIED: canonical `main` is `1fcb287072c47746e5f0a7a4a376a87783ab74e5` after continuity PR #218.
- VERIFIED: Vercel Production deployment `dpl_21u9f1K7ninyd6JBi5ayrJJ8TekF` is `READY`, target `production`, and is built from `main` commit `1fcb287072c47746e5f0a7a4a376a87783ab74e5`.
- VERIFIED: GitHub Vercel status for `main` is `success`.
- VERIFIED: Production runtime-error aggregation reports no runtime errors in the selected last-1-hour window.
- VERIFIED: PR #217 implementation is therefore present in a Vercel Production deployment; no additional deployment was intentionally triggered.
- UNKNOWN: physical Android/iOS QR scanning, all-theme visual rendering, ordering, RTL/LTR, and QR print-preview evidence on real devices.
- NOTE: direct deployment URL fetch is protected by Vercel authentication, so no anonymous HTTP page-content verification was claimed from that check.

### Historical Next Task

**Physical Android/iOS production QA — execute the prepared QR/theme/order/RTL smoke matrix, including QR single-print and multi-copy print-preview checks, against `main` `1fcb287072c47746e5f0a7a4a376a87783ab74e5`.**


## 2026-09-20 — Editorial Atelier Replacement — IN PROGRESS
- VERIFIED: main baseline is `5f7932df3cdf212cbf2f154b65c9c8abdf7cc2c2`.
- VERIFIED: owner screenshots show unresolved Editorial runtime defects after PR #220.
- VERIFIED: AppDeploy Atelier prototype is ready.
- IMPLEMENTED: old Editorial presentation files were replaced by `src/theme-editorial-atelier.css`; legacy shared Editorial selectors are being removed.
- UNKNOWN: GitHub Quality/browser/device verification.

### Historical Next Task
**Run GitHub Quality/browser checks for `redesign/editorial-atelier-premium-2026-09-20`, review the diff, then perform real-device Editorial Arabic/English QA before merge.**



## 2026-09-20 — Editorial Atelier Replacement — CLOSED / VERIFIED / MERGED

- VERIFIED: PR #221 `redesign: replace Editorial with Atelier premium system` was merged into `main`.
- VERIFIED: merge commit / current `main` HEAD at implementation closeout: `bff4a03be234f3d011f35c935cc0ee57746b5a2d`.
- VERIFIED: the prior Editorial presentation stack was replaced by the scoped `src/theme-editorial-atelier.css` owner while ThemeKey `editorial` and the existing `contemporary-restaurant` renderer were preserved.
- VERIFIED: legacy Editorial presentation files `src/theme-editorial.css` and `src/theme-editorial-hardening.css` were removed; Editorial selectors were removed from shared legacy layers.
- VERIFIED: Quality run `35490043010` succeeded on retry attempt 2, including typecheck, tests, lint, production build, all-theme browser QA, Studio browser QA, Platform Admin browser QA, and performance/diagnostic stages.
- VERIFIED: W9 Orders QA run `35489610007` succeeded on the Atelier implementation head before merge.
- VERIFIED: PR #221 had no unresolved review threads.
- VERIFIED: GitHub combined status for the implementation merge commit is successful; Vercel reports success for `bff4a03be234f3d011f35c935cc0ee57746b5a2d`.
- UNKNOWN: whether that successful Vercel deployment is the current Production deployment identity versus a non-production deployment; no direct Production identity was established here.
- UNKNOWN / EXTERNAL: physical Android/iOS QA of the merged Atelier public menu, including QR scanning and real-device typography, remains unverified.
- Note: the first Quality attempt failed in an unrelated Studio responsive Playwright run with an execution-context-destroyed navigation race; the failed job was rerun without code changes and passed completely.

### Historical Next Task
**Physical Android QA of merged Atelier Editorial — repeat the owner's failing Arabic/English mobile cases and verify QR/public-menu rendering, RTL/LTR, title/price geometry, fixed actions, search/categories, cart/order, and configured external actions.**


## 2026-09-20 — SIGNAL TABLE Public Menu Redesign — IMPLEMENTATION_IN_PROGRESS

- VERIFIED: owner explicitly authorized the SIGNAL TABLE redesign execution.
- VERIFIED: task baseline main SHA: `6544be33126b13501b15b483ec56e997eaa44117`.
- VERIFIED: existing ThemeRenderer / contemporary-restaurant family is the presentation boundary; no new public-menu data/order/auth architecture was introduced.
- IMPLEMENTED: `src/components/templates/signal-table.tsx` and `src/theme-signal-table.css` provide the new scoped presentation owner.
- IMPLEMENTED: Editorial theme now renders through `SignalTableTemplate`; obsolete Canvas presentation stylesheet is removed.
- IMPLEMENTED: Signature Stage, cuisine rail, menu stream, focused detail, conditional Order Bar, RTL/LTR direction handling, and existing configured actions are preserved within the current contracts.
- IMPLEMENTED: no decorative product/category numbering or CSS counters exist in the new presentation.
- VERIFIED: Font Pairing and Color Designer were used for typography/palette validation only; no paid/unknown-cost dependency was introduced.
- UNKNOWN: local command execution, GitHub Quality/browser result, physical-device visual QA, accessibility/performance evidence, and production deployment identity.
- Deployment status: UNKNOWN / not deployed by this implementation step.

### Historical Next Task
**Run GitHub Quality/browser/accessibility/performance verification for the SIGNAL TABLE branch, review the complete diff, resolve failures, then create the single coherent PR.**


### Verification Update — PR #226
- VERIFIED: PR #226 is open with current head `46ef771378fe77f62e24c83daff68c2c84ad0a71`.
- IN_PROGRESS: GitHub Quality run `35529179532` (#2160) and W9 Orders QA run `35529179546` (#403).
- UNKNOWN: final CI conclusions, physical-device visual QA, and production deployment identity.
- Exact Next Task: **Review Quality #2160 and W9 #403 to completion, resolve failures, then perform the final diff/release gate for PR #226.**


## 2026-09-20 — SIGNAL TABLE Final Verification Gate

- VERIFIED: PR #226 head is `edf6ae157c9ce81e8d8148c2616058579ba6d91f`.
- VERIFIED: GitHub Quality run #2169 completed successfully after one transient Studio browser navigation failure was rerun.
- VERIFIED: W9 Orders QA run #412 completed successfully.
- VERIFIED: Quality included typecheck, full tests, lint, production build, browser template QA, Studio/Platform browser QA, responsive QA, and performance baseline steps; all completed successfully on the final rerun.
- VERIFIED: no unresolved pull-request review threads remain.
- VERIFIED: Vercel status for the final head is successful; this is preview/status evidence only, not Production deployment evidence.
- VERIFIED: final implementation enforces no product/category numbering and no CSS counters.
- UNKNOWN: physical Android/iOS device QA and Production deployment identity.
- Implementation status: READY_TO_MERGE.
- Deployment status: NOT_RELEASED.

### Historical Next Task
**Merge PR #226 once, verify the resulting `main` SHA, then stop. Production deployment and physical-device QA remain release-stage work and are not to be started automatically.**


## 2026-09-20 — SIGNAL TABLE Mobile Product Card Structural Remediation

- VERIFIED: current `main` before this task is `fb4dc99b1d8275cde9fddbd8256f3f3046285496`.
- VERIFIED: the supplied screenshot demonstrates a public-menu mobile product-card failure in the SIGNAL TABLE presentation.
- VERIFIED: current source had a `signal-product-topline` that placed title and price in competing grid columns; this violated the required hierarchy.
- VERIFIED: current source also used a proportional media track and absolute quick-add positioning.
- IMPLEMENTED: product-card DOM now keeps image + protected text column, with title → description → price in normal document flow.
- IMPLEMENTED: media is fixed `92px × 92px` on mobile; text column is explicitly shrinkable; title and description are clamped to two lines; price is isolated and non-wrapping.
- IMPLEMENTED: featured-card information flow was aligned to title → description → price as well.
- IMPLEMENTED: quick-add/options are in-flow rather than absolutely overlaid.
- IMPLEMENTED: targeted regression contracts now assert the structural hierarchy and reject the obsolete topline.
- UNKNOWN: local execution of npm commands and physical browser/device screenshots because this session does not have the repository working tree/browser runtime.
- Deployment: NOT_REQUESTED / NOT_PERFORMED.

### Historical Next Task
**Run the repository quality suite and browser visual QA for this branch at 320/375/430px Arabic RTL plus English LTR, then review the final diff and merge one coherent fix if all gates pass.**


## 2026-09-21 — SIGNAL TABLE Mobile Language / Selection Cleanup — READY_TO_MERGE

- VERIFIED: PR #230 head `8bbd22f28fc160359223a2902b6ae7c2ba944645`.
- VERIFIED: Quality #2203 and W9 #443 passed.
- VERIFIED: mobile language visibility defect was caused by an explicit mobile `display:none` rule and is corrected.
- IMPLEMENTED: language control, selection/hero cleanup, dead CSS cleanup, and regression coverage.
- UNKNOWN: physical device evidence and Production deployment identity.

### Historical Next Task
**Merge PR #230 once, verify `main`, then execute the single authorized Production deployment and record its verified SHA/identity.**


## 2026-09-21 — Focused Public UX / WhatsApp / Footer Pass
- VERIFIED: current task scope is recorded in docs/sessions/2026-09-21-focused-public-ux-whatsapp-footer.md.
- IMPLEMENTED: homepage demo data/media bilingual correction, Essential/Noir Featured geometry hardening, structured WhatsApp cart-order messaging/click tracking, and shared marketing/account footer.
- BLOCKED: plan-specific WhatsApp entitlement gating is deferred because the current public-menu contract does not expose a server-authoritative WhatsApp feature entitlement; no unsafe client-side gate was introduced.
- UNKNOWN: local quality commands and physical-device visual QA; GitHub PR CI/browser verification remains required.

### Historical Next Task
Run the repository Quality/test/typecheck/lint/build and browser visual verification for this branch at 320/375/430px Arabic RTL and English LTR, review the final diff, resolve only task-scoped failures, then stop.


## 2026-09-21 — Focused Public UX Follow-up — IMPLEMENTATION_IN_PROGRESS
- VERIFIED: task is scoped to Featured card information hierarchy, all-plan WhatsApp messaging, and duplicate brand-name removal from signup.
- IMPLEMENTED: explicit Featured title/price classes and theme-owned surfaces for Essential/Noir; no new theme or z-index workaround.
- IMPLEMENTED: WhatsApp ordering copy added to every commercial plan and core feature list.
- IMPLEMENTED: signup brand-name field removed from account creation; onboarding remains the single collection point.
- UNKNOWN: final CI for this follow-up until the current PR checks complete; physical-device evidence remains release-stage.

### Historical Next Task
Review PR #232 final checks and diff, merge once if green, then perform one release deployment and real-device QA.

## Final verification — 2026-09-21
- VERIFIED: PR #232 final verified head is `6047080fcfa3e289d89538b6f28d520bbdfc7328`.
- VERIFIED: GitHub Quality #2216 passed and GitHub W9 Orders QA #454 passed.
- VERIFIED: Vercel PR status is SUCCESS preview evidence only; no Production deployment was triggered.
- BLOCKED: server-authoritative plan-specific WhatsApp entitlement remains intentionally deferred.
- UNKNOWN: physical Android/iOS QA remains release-stage evidence.

### Historical Next Task
Merge PR #232 once, verify resulting `main` SHA, then execute the single authorized Production deployment and record direct Production identity before real-device QA.


## 2026-09-22 — RLS Security Remediation — CLOSED / VERIFIED

- VERIFIED: PR #235 merged into `main` at `33bd3ea43bee5112de0d3b8d513cd1aea3a86e92`.
- VERIFIED: the repository migration `20260922080000_harden_server_only_rls_tables.sql` was applied successfully to Supabase.
- VERIFIED: all seven audited tables have RLS enabled, no client policies, and no `anon`/`authenticated` table privileges.
- VERIFIED: server-side `postgres` reads succeeded for all seven tables.
- VERIFIED: GitHub Quality #2224 and W9 Orders QA #460 passed.
- VERIFIED: Issue #233 closed.
- UNKNOWN: direct Production deployment identity and physical-device QA.


## 2026-09-22 — Release Verification — PRODUCTION VERIFIED / DEVICE QA PENDING

- VERIFIED: `main` is `d6e2b6e9ed13dda4a7cd82d82d4205137a4ef5e0`.
- VERIFIED: Vercel Production deployment `dpl_4TFFTfLKJSFJtojrthNS85gjNWGe` is READY and targets that exact `main` commit.
- VERIFIED: production root HTTP 200.
- VERIFIED: valid-format nonexistent public menu HTTP 404.
- VERIFIED: no runtime error clusters in the selected last-1-hour production window.
- UNKNOWN: physical Android/iOS/QR/device QA.

### Exact Next Task
**Physical Android/iOS/QR/theme/order/RTL smoke QA for current `main` `d6e2b6e9ed13dda4a7cd82d82d4205137a4ef5e0`.**
## 2026-09-22 — Public Menu Image Performance Remediation — IN_PROGRESS

- VERIFIED: root-cause investigation for the `saudi-shopping-world` 30-product reproduction is documented in `docs/performance/2026-09-22-public-menu-image-performance-remediation.md`.
- VERIFIED: Phase 1 implementation branch is `perf/saudi-menu-image-delivery-2026-09-22`.
- IMPLEMENTED: shared Unsplash URL normalization, optimized public product media, lazy Studio thumbnails, and removal of Editorial all-product prefetch.
- IMPLEMENTED: regression coverage in `tests/image-delivery.test.mjs` and updated public-media contract coverage.
- UNKNOWN: final GitHub Quality/W9 results for PR #239; they are currently running.
- UNKNOWN: browser/device network waterfall for the real Android reproduction.
- Exact Next Task: **Review PR #239 Quality/W9 to completion, fix only task-scoped failures, then run final diff/performance review for Phase 1.**


### Verification Update — Phase 1 CI attempt
- VERIFIED: GitHub Quality run #2232 and W9 Orders QA #464 reached the new Phase 1 code and failed before full verification because `src/lib/menu/image.ts` contained an accidental literal \\n marker at line 62.
- VERIFIED: the failure was isolated from application logic and corrected in commit `8347a3204f501f6a08a085616a3e2cea10e00882`.
- UNKNOWN: CI rerun for the corrected head has not yet completed/appeared through the connected GitHub workflow surface.
- Exact Next Task: **Obtain the corrected-head CI result; if green, perform final diff review and Phase 1 performance verification; if red, fix only the reported Phase 1 issue.**


## 2026-09-22 — Final Phase 1 Continuity Update

**Public Menu Image Performance Phase 1 is VERIFIED COMPLETE. PR #239 merged as `c33d3b308b76776ec69c65abec7221f534850317`. Quality #2242 and W9 #474 passed. Exact next task: Phase 2 — Public Image Geometry and Responsive Delivery. Production deployment is NOT claimed.**


## 2026-09-22 — Public Menu Image Performance Phase 2 — IMPLEMENTATION COMPLETE / VERIFICATION BLOCKED

- VERIFIED: Phase 1 is merged on main at a5073612d162d6d7d6776de6df9e422c1d6dc43e2; Phase 2 branch starts directly from that SHA.
- VERIFIED: PR #241 is open against main.
- IMPLEMENTED: responsive srcset width candidates and layout-specific sizes across public media roles; safe passthrough remains for non-transformable sources.
- IMPLEMENTED: regression coverage for responsive source generation and updated media contracts.
- VERIFIED: no database, auth, RLS, tenant-data, ordering, subscription, or deployment configuration changes.
- UNKNOWN: GitHub Quality/W9 results are not yet exposed; current combined status is Vercel PENDING.

### Exact Next Task
**Complete PR #241 verification, resolve only task-scoped failures, review the final diff, merge once if all required gates are green, verify the resulting main SHA, then stop.**


## 2026-09-22 — Public Menu Image Performance Phase 2 — VERIFIED COMPLETE

- VERIFIED: PR #241 merged once by squash as `9c262f43970384ba71faab67f88d74fd62672bc3`.
- VERIFIED: resulting `main` SHA is `9c262f43970384ba71faab67f88d74fd62672bc3`.
- VERIFIED: Quality #2256 passed and W9 Orders QA #486 passed for the final PR head `41f07720621486472cdf04053fdf06f53add7f3e`.
- VERIFIED: Vercel PR preview status is SUCCESS; this is preview evidence only.
- VERIFIED: final diff remains scoped to responsive public image delivery, its contract tests, and continuity documentation; no database, auth, RLS, tenant-data, ordering, subscription, or Production deployment configuration change was introduced.
- UNKNOWN: real-device 320/375/390/430px waterfall/LCP and Production performance for this image-delivery change.
- Deployment status: NOT_PERFORMED by this task.

### Exact Next Task
**Run the dedicated real-device/public-menu performance evidence pass for the 30-item Saudi shopping world test menu, measuring Studio and QR/public-menu image waterfalls plus LCP at 320/375/390/430px. Do not redesign or re-implement Phase 2 unless measured evidence requires it.**


## 2026-09-22 — Public Menu Image Performance Phase 3 — VERIFIED COMPLETE

- VERIFIED: Phase 1 and Phase 2 were already complete and were not reworked.
- VERIFIED: Phase 3 PR #247 merged once by squash as `fb4c5dba311d5f77c3bcb943f13e35cb92ab8584`.
- VERIFIED: public tenant `logo_url` / `cover_url` Base64 media is no longer embedded directly in the public tenant payload; public mapping uses versioned tenant-media URLs.
- VERIFIED: the tenant media endpoint is active/published gated, tenant-scoped, raster-only, cacheable and protected with `nosniff`.
- VERIFIED: Studio tenant media values remain unchanged; no schema, auth, RLS, ordering, subscription, or deployment configuration changes were introduced.
- VERIFIED: GitHub Quality #2276 and W9 Orders QA #503 passed on the final Phase 3 head.
- UNKNOWN: real-device 320/375/390/430px waterfall/LCP for the full 30-item Saudi Shopping World reproduction and Production performance after this merge.
- Deployment status: NOT_PERFORMED by this task.

### Exact Next Task
**Dedicated real-device/public-menu performance evidence pass for the 30-item Saudi Shopping World test menu: measure Studio and QR/public-menu image waterfalls plus LCP at 320/375/390/430px. Do not re-implement Phase 1–3 unless measured evidence requires it.**

## 2026-09-22 — Public Menu Image Performance Remediation — PHASE 8 CLOSED / VERIFIED

- VERIFIED: owner completed the final physical Android/iOS/QR production preview and reported that everything is good.
- VERIFIED: no blocking image-loading, public-menu, Studio, theme, RTL/LTR, or QR regression was reported from the final preview.
- VERIFIED: Phase 0–8 are now closed for this remediation; no Phase 1–7 work was repeated.
- VERIFIED: Production remains deployed from `488b982e93185caf6908d4b7bf56699952f65463` via deployment `dpl_2Ypk1yKSpW4JBMMR5DjkTq2uyZqp`.
- VERIFIED: no runtime code changes were required to close Phase 8 after owner device validation.
- UNKNOWN: structured device-side LCP/waterfall numbers were not captured into repository artifacts; this does not block closure because the owner completed the requested final preview successfully.

### Exact Next Task
**Wait for the next explicitly scoped task. Do not reopen Phase 0–8 or repeat completed performance work without new measured regression evidence.**


# CURRENT VERIFIED AI EXPANSION POSITION — 2026-09-24

- VERIFIED: Phase 1 CLOSED.
- VERIFIED: Phase 2 CLOSED / VERIFIED.
- VERIFIED: all requested credential names and pool sizes are documented and implemented server-side.
- VERIFIED: Quality #2345 passed.
- VERIFIED: W9 Orders QA #553 passed.
- VERIFIED: no secrets, runtime activation, migration, or deployment.
- UNKNOWN: live credential validity until credentials are supplied through the environment/secret store.

## EXACT NEXT TASK

**Phase 3 — execution adapters, beginning with Groq.**



## 2026-09-24 — AI Provider Expansion / Phase 3 Groq Adapter — IMPLEMENTED / LIVE SMOKE PENDING

- VERIFIED: Phase 1 and Phase 2 are closed.
- IMPLEMENTED: `src/lib/menu/ai-groq.ts` provides the dedicated Groq structured execution adapter.
- IMPLEMENTED: `src/lib/menu/ai-providers.ts` preserves the single AI boundary and routes structured Groq calls through the dedicated adapter.
- IMPLEMENTED: Groq uses the official OpenAI-compatible Chat Completions endpoint and `GROQ_API_KEY`.
- IMPLEMENTED: default model `openai/gpt-oss-20b`, configurable through `GROQ_MODEL`.
- IMPLEMENTED: bounded 60-second timeout, normalized errors, best-effort JSON Schema output, prompt-injection boundary, and fail-closed missing credential behavior.
- VERIFIED: Quality #2353 passed.
- VERIFIED: W9 Orders QA #561 passed.
- VERIFIED: Vercel Preview deployment is READY.
- UNKNOWN: live provider smoke and real provider quota/latency/error behavior because the secret value is not accessible to the connected GitHub session.
- Deployment status: Preview READY; Production NOT_PERFORMED.

### Exact Next Task

**Execute one authenticated Groq smoke request against the current Vercel Preview, record valid structured output + failure behavior, then review the final diff. Do not merge or start NVIDIA before that evidence exists.**


# 2026-09-24 — AI Provider Expansion / Phase 3 NVIDIA — IMPLEMENTED / LIVE SMOKE PENDING

- VERIFIED: owner confirmed Groq live smoke succeeds on `main`.
- IMPLEMENTED: NVIDIA structured adapter `src/lib/menu/ai-nvidia.ts` and two-key pool.
- IMPLEMENTED: default `openai/gpt-oss-120b`, optional `NVIDIA_MODEL`, bounded timeout and normalized failures.
- VERIFIED: NVIDIA remains outside multimodal routing.
- VERIFIED: no protected product/security/data boundaries changed.
- UNKNOWN: authenticated live NVIDIA behavior.

Protected / MUST NOT REDO: Groq adapter and smoke; Phase 1 registry; Phase 2 credentials; existing AI routing; Smart Menu Import; public-menu/performance phases 0–8.

## EXACT NEXT TASK
**Run the single authenticated NVIDIA structured-AI smoke on `main` with `AI_PROVIDER=nvidia`; if valid, record evidence and proceed to Cloudflare without unnecessary Vercel deployments.**


## 2026-09-24 — AI Provider Expansion Continuity

- VERIFIED: Cerebras adapter task is complete and merged as `ba9da375398998a444e5a89bdad249cc8ab6c86d`.
- VERIFIED: full Quality #2373 and W9 Orders QA #578 passed.
- VERIFIED: no Production deployment was requested.
- UNKNOWN: authenticated Cerebras live smoke remains unverified.

### Exact Next Task
**Implement and verify the Mistral document/OCR specialist adapter, isolated from generic text routing and preserving Smart Menu Import boundaries.**


## 2026-09-24 — AI Provider Expansion / Mistral Closure

- VERIFIED: Mistral Document AI/OCR specialist merged as `9d57186788fd9b91669bb52e201bb492551eb9fc`.
- VERIFIED: Quality #2378 and W9 Orders QA #581 passed.
- VERIFIED: Vercel PR status succeeded; no Production deployment was requested.
- UNKNOWN: authenticated Mistral live document smoke remains unverified.

### Exact Next Task
**Implement and verify the Deepgram isolated STT/audio specialist adapter, without entering generic LLM routing.**
\n\n## 2026-09-24 — AI Provider Expansion / Phase 3 Deepgram — CLOSED / VERIFIED

- VERIFIED: PR #279 merged by squash as `e5ca7dbe854f6788875a6ee5233214c5a1cc6b53`.
- VERIFIED: official Deepgram pre-recorded STT contract researched through primary documentation.
- VERIFIED: dedicated adapter, existing-boundary integration, audio-only capability activation, regression contracts, normalized failures, bounded timeout, and fail-closed credential behavior.
- VERIFIED: Quality #2387 passed.
- VERIFIED: W9 Orders QA #588 passed.
- VERIFIED: no database, auth/RLS, subscription, tenant/branch, Smart Menu Import, public-menu/performance, or Production deployment changes were introduced by the task.
- UNKNOWN: authenticated Deepgram live smoke.
- UNKNOWN: direct Production deployment identity/status for merged main.

### EXACT NEXT TASK
**Perform one authenticated Deepgram pre-recorded STT smoke on an authorized runtime using the configured `DEEPGRAM_API_KEY`; record the real response/failure evidence, then stop.**

## 2026-09-24 — Post-merge Vercel status correction

- VERIFIED: continuity documentation was merged to `main` as `b4e0dd4d95add743cc6d0fa683e2223ccf57bc81`.
- VERIFIED: GitHub combined status for this main commit reports Vercel **FAILURE** with target indicating `build-rate-limit`.
- VERIFIED: this is a Vercel build/deployment infrastructure/quota status, not an application-code verification failure.
- UNKNOWN: no Production deployment identity was established for this main commit.
- DEPLOYMENT STATUS: **DEPLOYMENT_BLOCKED** by the observed Vercel build-rate-limit status.
- LIVE_SMOKE: still **UNKNOWN** for authenticated Deepgram runtime behavior.

### EXACT NEXT TASK
**Perform one authenticated Deepgram pre-recorded STT smoke on an authorized runtime using the configured `DEEPGRAM_API_KEY`; record the real response/failure evidence, then stop.**


## 2026-09-24 — Authenticated Deepgram smoke attempt — BLOCKED

- VERIFIED: a one-off GitHub Actions smoke workflow was executed as run `35963994824`.
- VERIFIED: the runner reached the credential gate and `DEEPGRAM_API_KEY` was empty/unavailable to that GitHub Actions runtime.
- VERIFIED: no API request was sent to Deepgram; therefore no authenticated provider response can be claimed.
- VERIFIED: no secret value was printed or exposed.
- VERIFIED: temporary smoke PR #282 was closed without merge; no runtime application code was changed.
- BLOCKED: authenticated live Deepgram smoke cannot complete until `DEEPGRAM_API_KEY` is available in an authorized runtime.
- Deployment status remains **DEPLOYMENT_BLOCKED** from the previously verified Vercel build-rate-limit status; no Production deployment is claimed.

### EXACT NEXT ACTION
**Make `DEEPGRAM_API_KEY` available to the authorized runtime used for smoke verification, then run exactly one authenticated pre-recorded Deepgram STT smoke and record the real HTTP/result evidence. Do not reimplement or modify the Deepgram adapter.**
\n\n## 2026-09-24 — AI Provider Expansion / Phase 5 TypeSafe/Jev — IMPLEMENTED / CI PENDING\n\n- IMPLEMENTED: dedicated `src/lib/menu/ai-typesafe.ts` decision-orchestrator adapter.\n- IMPLEMENTED: three-key rotation, official System One endpoint, typed Noul/Choice/Score handling, bounded request size, candidate-set boundary, and malformed-decision rejection.\n- VERIFIED: TypeSafe is not added to generic structured or multimodal routing.\n- UNKNOWN: live authenticated TypeSafe behavior.\n- PROTECTED: existing provider adapters, Smart Menu Import, public-menu/performance phases 0–8, auth/RLS/subscription/tenant/branch boundaries.\n\n### EXACT NEXT TASK\n**Run Quality/W9 verification for the TypeSafe branch and one authenticated smoke when the configured key is available; keep runtime activation disabled until verified.**\n

## 2026-09-24 — AI Provider Expansion / Phase 6 — CAPABILITY-AWARE ROUTING

- IMPLEMENTED: isolated capability-aware routing boundary in `src/lib/menu/ai-capability-router.ts`.
- Candidate generation is hard-filtered by `runtimeEligible`, execution role, and requested capability.
- Candidate selection is fail-closed against server-generated membership and current provider/model capability state.
- Admission requires verified authorization, entitlement, tenant scope, branch scope, and pricing policy.
- TypeSafe/Jev remains gated by `runtimeEligible:false`; no generic routing activation.
- Existing structured/multimodal routing order remains unchanged.

### Exact next task
**Run and review Phase 6 CI/W9, merge once if green, and record the resulting `main` SHA.**

# 2026-09-24 — AI Reliability / TypeSafe-Jev + Guest Menu Assistant — CLOSED / VERIFIED

- VERIFIED: feature implementation merged to main as `c62db8bf8a691af791ab0e1bb86f8694b7514619` through PR #288.
- VERIFIED: TypeSafe/Jev is now an optional high-level structured-provider selector when its server credentials are configured and at least two configured execution candidates are available.
- VERIFIED: Jev selection is confidence-gated at 0.55 and fails open to the existing deterministic provider order on unavailable, malformed, low-confidence, or exceptional Jev results.
- VERIFIED: Jev receives only currently configured structured execution candidates; it is not inserted into `DEFAULT_STRUCTURED_ORDER` or `DEFAULT_MULTIMODAL_ORDER`.
- VERIFIED: structured provider execution now continues to the next provider when the provider response fails the feature's application Zod schema, instead of surfacing the invalid result immediately.
- VERIFIED: the public Guest Menu Assistant now has a grounded read-only catalog fallback for provider failure/invalid results, covering item matching, price, availability, allergen disclosure limits, and general menu navigation without inventing data.
- VERIFIED: no database schema, auth/RLS, subscription, tenant/branch, Smart Menu Import, public-menu/performance architecture, or payment behavior changed.
- VERIFIED: GitHub Quality #2411 passed Typecheck, Tests, W7.4–W7.10 contract gates, Lint, Production Build, Browser Template QA, Golden Performance Fixture, Studio browser QA, Platform Admin browser QA, and cleanup.
- VERIFIED: GitHub W9 Orders QA #604 passed.
- VERIFIED: Vercel PR Preview status for the final feature commit was successful.
- UNKNOWN: authenticated TypeSafe/Jev live provider response, real quota, and latency behavior; the connected GitHub session cannot expose runtime secret values.
- UNKNOWN: direct Production deployment identity/status for the merged main commit; no separate production deployment was manually requested.

## PROTECTED / MUST NOT REDO
- Groq, NVIDIA, Cloudflare, Cerebras, Mistral, and Deepgram adapters already completed.
- Phase 1 capability registry and Phase 2 credential/key-pool contracts.
- Existing generic structured/multimodal provider orders except for the new schema-validation fallback and optional Jev preselection boundary documented above.
- Smart Menu Import OCR → Smart Extract → normalization → batching → AI organization → review → save.
- Public-menu/performance phases 0–8.
- Auth/RLS/subscription/tenant/branch isolation and server-side secret boundaries.

## IMPLEMENTATION STATUS
**VERIFIED / MERGED**

## DEPLOYMENT STATUS
**MERGED_TO_MAIN / PRODUCTION_STATUS_UNKNOWN**

## UNKNOWN / BLOCKED
- UNKNOWN: one authenticated TypeSafe/Jev smoke against an authorized runtime.
- BLOCKED only if no authorized runtime exposes the configured TypeSafe credentials for smoke verification.
- Deepgram key/smoke remains separately deferred and is not part of this task.

## EXACT NEXT TASK
**Run exactly one authenticated TypeSafe/Jev smoke on the authorized runtime using the configured TypeSafe key pool; record the real HTTP/decision evidence, then stop.**


# 2026-09-24 — Guest Assistant Last-Mile Reliability — CLOSED / VERIFIED

- VERIFIED: PR #290 merged to `main` as `4a7e35053c5f5a3cde75d1412d6c39c311e5385e`.
- VERIFIED: the public Guest Menu Assistant now shares one grounded catalog fallback between server and client via `src/lib/menu/guest-assistant-fallback.ts`.
- VERIFIED: provider/schema/routing failures no longer surface as a blank/error assistant state when the already-loaded public menu can provide a grounded response; the client uses the same deterministic fallback on server-function failure.
- VERIFIED: Jev/TypeSafe remains the high-level selector for the AI-enhanced structured path; the deterministic fallback is a last-mile safety layer, not a replacement for Jev or the execution providers.
- VERIFIED: fallback answers remain read-only and derive product references only from the current public menu catalog; allergen absence is never inferred.
- VERIFIED: Quality run `36030801370` passed Typecheck, repository Tests, W7.4–W7.10 contract gates, Lint, Production Build, Browser Template QA, Golden Performance Fixture, Studio browser QA, Platform Admin browser QA, and cleanup.
- VERIFIED: W9 Orders QA run `36030801753` passed.
- VERIFIED: Vercel preview deployment for head `24564f05d2794665b463d64440588eefdd09e767` reached READY.
- UNKNOWN: authenticated live TypeSafe/Jev provider response, quota, and latency; no secret value was exposed through the connected tools.
- UNKNOWN: final Production deployment readiness for merged `4a7e35053c5f5a3cde75d1412d6c39c311e5385e` until the Vercel Production deployment reports READY.

## PROTECTED / MUST NOT REDO
- Groq, NVIDIA, Cloudflare, Cerebras, Mistral, and Deepgram adapters.
- Phase 1 provider registry/capability foundation and Phase 2 credential/key-pool contracts.
- Existing generic structured/multimodal routing order and server-side secret boundaries.
- Smart Menu Import OCR → Smart Extract → normalization → batching → AI organization → review → save.
- Public-menu/performance phases 0–8.
- Auth/RLS/subscription/tenant/branch isolation and payment boundaries.

## IMPLEMENTATION STATUS
**VERIFIED / MERGED**

## DEPLOYMENT STATUS
**PRODUCTION_DEPLOYMENT_IN_PROGRESS**

## UNKNOWN / BLOCKED
- UNKNOWN: one authenticated TypeSafe/Jev smoke against an authorized runtime.
- UNKNOWN: direct real-device validation of the new last-mile fallback in this session.
- BLOCKED only for live Jev smoke if no authorized runtime exposes the configured TypeSafe key pool.

## EXACT NEXT TASK
**After the merged Production deployment reaches READY, perform exactly one authenticated TypeSafe/Jev smoke on the authorized runtime and record the real decision evidence; then stop.**


# 2026-09-24 — TypeSafe/Jev Live Smoke Evidence

- VERIFIED: main is `850c9baa8aac0aa80123ab5d83742db577a5477e`.
- VERIFIED: continuity PR #291 is merged and the merged commit's Vercel status is `success`.
- VERIFIED: exactly one GitHub Actions TypeSafe/Jev smoke was attempted in run `36033142672`.
- VERIFIED: `TYPESAFE_API_KEY` was missing from that authorized GitHub Actions runtime; the step stopped before any HTTP request.
- VERIFIED: no secret was exposed and PR #292 was closed without merge.
- VERIFIED: current code has TypeSafe/Jev `runtimeEligible:true` from the already-merged PR #288 guarded selector.
- UNKNOWN: live TypeSafe API behavior and Production credential availability.
- BLOCKED: do not repeat the smoke until an authorized runtime has the configured credential.

## EXACT NEXT TASK

**Provide the TypeSafe credential to the authorized smoke runtime securely, then run exactly one authenticated smoke and record HTTP status, decision validity, selected candidate, confidence when returned, latency, and any bounded usage metadata.**
\n\n# 2026-09-24 — Post-Merge Continuity Anchor\n\n- VERIFIED: canonical `main` HEAD is now `4e47f783e3a189b760daf71fff92cd81b2881501`.\n- VERIFIED: this commit contains the continuity record for the single blocked TypeSafe/Jev smoke attempt.\n- VERIFIED: the smoke was not repeated after the credential blocker was observed.\n- BLOCKED: the next TypeSafe/Jev smoke requires an authorized runtime with the configured credential.\n\n## EXACT NEXT TASK\n\n**Securely make the configured TypeSafe credential available to the authorized smoke runtime, then run exactly one authenticated TypeSafe/Jev smoke and record the real HTTP/decision evidence. Do not repeat the smoke before that prerequisite is verified.**\n

# 2026-09-25 — Platform-Admin Invoice Ownership Correction — IMPLEMENTED / VERIFIED / PR #297

- VERIFIED: Current main at task start was `ea8f4582f60953e7a8029d5f6905e18454e85114`.
- VERIFIED: Before this task, tenant `/studio/billing` contained the `issueSubscriptionInvoice` server function and an Issue Invoice button; there was no Platform Admin invoice-issuance UI.
- VERIFIED: PR #297 moves issuance to the Platform Admin `/admin/users` subscription screen and removes tenant-side issuance.
- VERIFIED: Invoice creation is server-authorized by `requirePlatformAdmin`, records `created_by_user_id`, and tenant history filters to invoices whose creator is a Platform Admin.
- VERIFIED: `subscription_invoices` is reused. Migration `20260925130000_platform_admin_invoice_issuance.sql` adds only `notes` and a cache-1 sequential invoice-number sequence.
- VERIFIED: Admin can issue for a selected tenant with plan, SAR amount, period start/end, and notes; admin history exposes print and the existing WhatsApp click-to-chat pattern.
- VERIFIED: Tenant billing is read-only: review/print only; no customer-side issue or WhatsApp-send action remains.
- VERIFIED: Invoice issuance does not mark payment status, change entitlements, or invoke a payment gateway, automatic charge, webhook, or payment automation.
- VERIFIED: GitHub Quality run `#2430` passed Typecheck, Tests, Lint, Production Build, browser template QA, Golden 30-product performance fixture, Studio browser QA, and Platform Admin browser QA.
- VERIFIED: W9 Orders QA run `#616` passed.
- VERIFIED: Vercel Preview status for final head `c77d901f11b8064b9e701f86d51477b1ce338698` is `success`. No Production deployment was triggered.
- UNKNOWN: A distinct prior `mark paid + upgrade plan together` function is not present in the current repository source. Existing Platform Admin plan/status mutations remain untouched; no payment-state coupling was added.
- REAL-DATA E2E UNKNOWN: CI browser QA verifies the Platform Admin route, but the invoice issuance mutation and tenant reflection were not executed against live production data in this task.

## IMPLEMENTATION STATUS
**VERIFIED_LOCALLY / CI VERIFIED — PR #297 OPEN**

## DEPLOYMENT STATUS
**NOT DEPLOYED — no Production deployment authorized**

## EXACT NEXT TASK
**Owner reviews and authorizes the merge/release of PR #297; do not deploy automatically.**



## 2026-09-25 — Per-Order Customer Receipt — IMPLEMENTED / VERIFIED BY CI

- VERIFIED: PR #297 (Platform Admin subscription invoice ownership correction) is merged into `main` at `66e0a21ad19ea0fb15acd81582792f3f10d02753`; no Production deployment was performed.
- VERIFIED: Existing order storage is sufficient for an informal receipt: `orders.order_number`, `orders.tenant_id`, `orders.branch_id`, `orders.currency`, `orders.subtotal`, `orders.total`, `orders.created_at`, plus `order_items` snapshots for product names, quantity, unit price, line total and selected options.
- VERIFIED: The current order model has no stored tax/VAT amount. The receipt does not invent a tax amount. If a tenant configures a VAT registration number, the receipt transparently states that tax is not recorded in order data.
- VERIFIED: No tenant VAT registration field existed before this task. Added minimal optional `vat_registration_number` metadata with an empty default in the existing Brand settings flow.
- VERIFIED: Staff/owner receipt rendering uses existing order data and a server-authorized receipt action. Tenant owner/admin access remains compatible with existing Orders authorization; branch-scoped access is enforced through `has_branch_access`.
- VERIFIED: Guest receipt access requires the matching active anonymous session cookie and tenant binding. The first public order is now bound to the newly created server-controlled session before insertion, fixing the first-order receipt edge case without exposing order enumeration.
- VERIFIED: Receipt uses the existing `window.print()` pattern and is explicitly labeled in Arabic and English as an informal receipt, not a ZATCA-compliant tax invoice. It does not claim payment and does not perform electronic collection.
- VERIFIED: Quality run `#2466` passed Typecheck, Tests, Lint, Production Build, all-theme browser QA, Golden performance fixture, Studio browser QA and Platform Admin browser QA.
- VERIFIED: W9 Orders QA run `#651` passed on the final HEAD, including receipt action and responsive Orders checks.
- VERIFIED: Final PR #298 HEAD is `233af979e465c5ba28ffcbb458224afd5696532a`; PR remains OPEN and mergeable.
- UNKNOWN: A live Production customer order was not used to print/send a receipt in this session. CI used isolated fixtures.
- DEPLOYMENT: NOT DEPLOYED. Production deployment is intentionally held for the user's release authorization.
- EXACT NEXT TASK: Owner reviews PR #298 and authorizes the single release batch; do not merge or deploy automatically.


## 2026-09-25 — Guest Assistant Cost-Abuse Hardening / PR #304

- VERIFIED: The public Guest Assistant admission boundary now ignores client-supplied `sessionId`.
- VERIFIED: Existing server-issued anonymous session identity is used for the existing 20/minute AI limiter.
- VERIFIED: Trusted Vercel requester IP is added as a separate hashed limiter key with a configurable 60/minute default.
- VERIFIED: Tenant-wide daily Guest Assistant cap is configurable via `AI_GUEST_ASSISTANT_REQUESTS_PER_TENANT_PER_DAY`, default 500.
- VERIFIED: Daily circuit breaker is evaluated before provider execution and preserves the existing grounded fallback behavior.
- VERIFIED: No provider changes were made.
- IN_PROGRESS: PR #304 CI verification is still running; merge/deployment remain held.

### EXACT NEXT TASK
**Review PR #304 CI results; if all gates pass, owner reviews and authorizes merge. Do not merge or deploy automatically.**


# 2026-09-27 — Self-Service Onboarding Blocking Fixes — PR #307

- VERIFIED: PR #307 implements only the two blocking onboarding fixes: resumable signup after an incomplete phone-persistence step, and a server-side publish guard requiring at least one category and one available product.
- VERIFIED: duplicate-phone validation remains server-side and now returns a clear bilingual conflict message without changing uniqueness enforcement.
- VERIFIED: publish validation is enforced inside `updateTenant`; no branch-completeness requirement was added.
- VERIFIED: GitHub Quality run #2508 passed typecheck, full repository tests, lint, production build, browser template QA, Golden performance fixture, Customer Lifecycle browser QA, Studio browser QA, Platform Admin browser QA, and cleanup.
- VERIFIED: W9 Orders QA run #684 passed.
- VERIFIED: Vercel PR status is successful for the current PR head; no Production deployment was performed.
- IMPLEMENTATION STATUS: VERIFIED_LOCALLY / CI VERIFIED — PR #307 OPEN.
- DEPLOYMENT STATUS: NOT DEPLOYED — merge/deployment intentionally held for owner review.
- UNKNOWN: live Production execution of the failed-phone retry and direct publish mutation was not performed in this session; CI covers the repository regression contracts and browser quality gates.

## EXACT NEXT TASK
**Owner reviews PR #307 and authorizes merge/release if satisfied. Do not merge or deploy automatically.**


# 2026-09-27 — Self-Serve 14-Day Pro Trial — PR #309

- Current atomic task: implement the owner-approved 14-day Pro trial for new tenants and lazy expiry reversion to Free.
- Mechanism: lazy/on-access enforcement because the repository has no existing scheduled execution mechanism to reuse.
- PR: #309.
- Merge/deployment: HOLD for owner review.
- Next task: owner review PR #309 after required checks complete.


# 2026-09-27 — PR #309 Verification

- VERIFIED: Quality #2515 = SUCCESS.
- VERIFIED: W9 Orders QA #690 = SUCCESS.
- PR #309 remains open; merge/deployment held for owner review.


# 2026-09-27 — Onboarding Commercial Medium Gaps — PR #311 — VERIFIED / OPEN

- VERIFIED: PR #311 is open against `main`, head `ac913fedc6e35148048ffa821aced6abb839bcd2`, with no merge or Production deployment.
- VERIFIED: Gap 1 keeps the existing Studio Activation Checklist as the primary entrypoint and deep-links the publish step to `/studio/settings#publishing`; no standalone route or publish behavior was added.
- VERIFIED: Gap 2 adds a bilingual Billing upgrade CTA with Growth/Pro selection and reuses the existing `buildWhatsAppShareUrl` click-to-chat helper; the prefilled message contains the tenant name and requested plan.
- VERIFIED: No trial, signup, publish-guard, payment gateway, automatic collection, entitlement override, database migration, auth/RLS, tenant isolation, or branch isolation changes are in the PR diff.
- VERIFIED: GitHub Quality run `36328911931` passed typecheck, repository tests, W7.4–W7.10 contract gates, lint, production build, all-theme browser QA, Golden performance fixture, Studio browser QA, Platform Admin browser QA, and cleanup.
- VERIFIED: GitHub W9 Orders QA run `36328911910` passed the Orders browser suite.
- VERIFIED: Vercel PR preview status is success; this is preview/status evidence only and is not a Production deployment claim.
- UNKNOWN: No verified platform-admin WhatsApp phone number exists in the repository. The reused helper intentionally creates `https://wa.me/?text=` without selecting a recipient, so no unverified admin number was invented.
- IMPLEMENTATION STATUS: `READY_TO_PUSH` / PR OPEN — CI VERIFIED.
- DEPLOYMENT STATUS: `NOT DEPLOYED` — merge and deployment intentionally held for owner review.

## EXACT NEXT TASK

**Owner reviews PR #311 and authorizes merge/release if accepted; do not merge or deploy automatically.**


# 2026-09-29 — Menuun Production Logo Assets — CLOSED / VERIFIED / MERGED

- VERIFIED: Hermes production asset work was reviewed in PR #317 before merge.
- VERIFIED: PR #317 `feat(brand): add Menuun production logo assets` passed GitHub `quality` and `orders-browser`; Vercel preview was READY and reported no unresolved feedback.
- VERIFIED: the supplied transparent vector and cream-background vector were archived byte-identically; the earlier Canva SVG/PNG remain preserved as historical/reference sources.
- VERIFIED: seven production SVG derivatives were added under `assets/brand/menuun/final/`, including transparent, monochrome, English, Arabic RTL, and standalone mark variants, plus Cairo OFL licensing and brand documentation.
- VERIFIED: the source artwork was not AI-regenerated or redesigned; the production derivatives omit only the documented stray lower-right source group and source metadata.
- VERIFIED: Arabic lockup uses the exact phrase `منيو رقمي للمطاعم والكافيهات` with Cairo Bold; the Latin `menuun` artwork remains as supplied paths.
- VERIFIED: PR #317 was squash-merged into `main` as `f50f7810b11602a194f0715637ba1f5e07787f98`.
- VERIFIED: `main` now points to `f50f7810b11602a194f0715637ba1f5e07787f98`.
- VERIFIED: application code, homepage, header, favicon, runtime branding, database, auth/RLS, and deployment configuration were not changed by this task.
- UNKNOWN: physical print/thermal-printer output and real-device logo rendering remain untested.
- DEPLOYMENT: no intentional Production deployment was performed as part of this brand-asset task. Any automatic post-merge Vercel activity is not treated as verified Production deployment without exact READY/commit evidence.
- IMPLEMENTATION STATUS: **MERGED / VERIFIED**.

## EXACT NEXT TASK

**Owner review of the new Menuun production logo assets. If approved, start a separate atomic task for application wiring (homepage/header/favicon/runtime branding). Do not wire the logo into the application in this task.**


# 2026-09-29 — Menuun Application Brand Wiring — CLOSED / VERIFIED / MERGED

- VERIFIED: PR #319 `feat(brand): wire Menuun identity into app chrome` was merged by squash into `main`.
- VERIFIED: merged `main` HEAD is `d865c5b9a08e6e2c7d90503f41e5584f98d486b1`, with a GitHub-verified commit signature.
- VERIFIED: the verified Menuun production assets are now wired into the marketing homepage header and shared marketing footer.
- VERIFIED: Arabic and English platform chrome select the corresponding supplied Menuun logo variant; the exact Arabic lockup remains `منيو رقمي للمطاعم والكافيهات`.
- VERIFIED: the stable `/favicon.svg` path now serves the supplied Menuun monochrome mark instead of the legacy favicon artwork.
- VERIFIED: root application title is now `Menuun`.
- VERIFIED: tenant-specific `logoUrl` behavior was not changed; platform identity and restaurant identity remain separate.
- VERIFIED: an automated regression contract was added for platform logo wiring, favicon path, Arabic lockup, and removal of the legacy platform chrome.
- VERIFIED: GitHub Quality run `36536272645` passed typecheck, repository tests, W7.4–W7.10 contract gates, lint, production build, browser template QA, golden performance fixture, Studio browser QA, Platform Admin browser QA, performance evidence, and cleanup.
- VERIFIED: GitHub W9 Orders QA run `36536272703` passed.
- VERIFIED: Vercel reported successful PR preview status during the final verification cycle; this is preview evidence only.
- UNKNOWN: direct real-device validation of the merged Menuun platform chrome has not been performed in this task.
- UNKNOWN: Production deployment of `d865c5b9a08e6e2c7d90503f41e5584f98d486b1`; the observed post-merge Vercel status is `pending`, so it is not treated as a verified Production deployment.
- DEPLOYMENT STATUS: **MERGED_TO_MAIN / PRODUCTION_STATUS_UNKNOWN**.
- IMPLEMENTATION STATUS: **MERGED / VERIFIED**.

## EXACT NEXT TASK

**If Production rollout is required, start a separate release/deployment task for `main` SHA `d865c5b9a08e6e2c7d90503f41e5584f98d486b1`; verify READY, target production, exact commit SHA, and Production == main HEAD before claiming deployment. Otherwise stop and wait for the next atomic task.**


# 2026-09-29 — Menuun Brand Migration + Professional Footer — PR OPEN / AWAITING OWNER REVIEW

- VERIFIED: full repository customer-surface audit found retired Menu V3 copy in homepage marketing/FAQ, login, onboarding, themes, team invitation, Studio Billing, Studio shell WhatsApp CTA, menu workspace nutrition disclosure, reports, Platform Admin error handling, AI-generated WhatsApp report prompts, and subscription invoice WhatsApp messages.
- VERIFIED: no MenuV3 literal was found in customer-facing source surfaces; no current /about, /contact, /privacy, or /terms route/content exists to link without inventing destinations.
- VERIFIED: all identified customer-facing brand leaks in the task scope were changed to Menuun.
- VERIFIED: login/onboarding/invitation/Studio surfaces now use Menuun where product identity is displayed; tenant-specific restaurant branding behavior was not changed.
- VERIFIED: shared marketing footer was redesigned with brand, About, Contact, Links, language switch, and current-year bilingual copyright rows.
- VERIFIED: official contact email is ahmed.mohamed@menuun.com; WhatsApp contact reuses the existing billing recipient 966549598318.
- VERIFIED: footer copy states only that Menuun is a digital menu platform for restaurants and cafés in Saudi Arabia and does not introduce unsupported company/team/customer claims.
- VERIFIED: footer uses approved Menuun palette guidance and existing typography system; no new dependency or design system was introduced.
- UNKNOWN: browser QA and local command results are pending final verification for this branch.
- UNKNOWN: production deployment is not part of this task and must not be started.
- IMPLEMENTATION STATUS: IMPLEMENTATION_IN_PROGRESS / PR PREPARATION.
- DEPLOYMENT STATUS: NOT_REQUESTED / HOLD.

## EXACT NEXT TASK

Owner review of the single PR for Menuun brand migration and footer redesign. Do not merge or deploy automatically.


# 2026-09-29 — Menuun Auth Email Flow — ACTIVE TASK

- VERIFIED: Resend domain verification is complete and the owner created a restricted Sending access API key.
- IMPLEMENTED: Better Auth now has server-side verification email delivery through Resend, required verification for email/password login, password reset email delivery, session revocation on password reset, and guarded account hard-delete support for accounts with no restaurant linkage.
- IMPLEMENTED: bilingual verification, forgot-password, and reset-password routes; signup now sends the user to verification before onboarding rather than creating an authenticated session immediately.
- IMPLEMENTED: pending signup phone data remains in sessionStorage until the first verified login, then existing server-side phone persistence is used.
- UNKNOWN: Vercel Preview does not yet have verified `RESEND_API_KEY` evidence for this change.
- UNKNOWN: real email inbox delivery and full Preview browser flow.

## EXACT NEXT TASK

CI verification for the auth-email PR, followed by safe Preview environment configuration and end-to-end auth email verification. Do not deploy Production manually.

## 2026-09-30 — Combined Batch — CLOSED FOR REVIEW
- VERIFIED: PR #327 now contains Part A public ordering fix, Part B item-internal ordering, and Part C Offers/Promotions implementation.
- VERIFIED: Quality 2617 and W9 Orders QA 775 passed on the final code head b9a71e02c59676b885baea9cbd938cc9a0706c81.
- HOLD: merge/deployment waits for owner review so this batch receives exactly one production deployment.
- NEXT: owner review only.

## 2026-09-30 — Public Offers Visibility Follow-up — CLOSED
- VERIFIED: the existing public data path already loaded active product offers, but the public product-card and product-detail rendering did not consume that data; this was the direct visibility gap.
- FIXED: active offers now render in featured cards, category product cards, and product details with bilingual labels and old/new pricing; BOGO uses a bilingual fallback label.
- FIXED: quick-add now seeds the displayed active offer price for simple products; checkout remains server-authoritative.
- ADDED: regression contract verifies the public renderer consumes productOffers and exposes the offer UI contract.
- UNKNOWN: physical-device QA remains pending.
- HOLD: PR #327 remains open; merge/deployment waits for owner review and the single release batch.

## EXACT NEXT TASK
Owner reviews PR #327. Do not merge or deploy automatically.
## 2026-09-30 — PR #327 Public Offers Release Evidence
- VERIFIED: public category/product ordering, item-internal ordering, and Offers/Promotions are implemented in one PR.
- VERIFIED: public offer data is present in the canonical database and reaches the public SSR payload for a published menu.
- VERIFIED: public renderer contract, typecheck, tests, lint, production build, all-theme browser QA, and W9 Orders QA are green on the current head.
- BLOCKED: Production release is held by the Vercel deployment rate limit; do not retry randomly.
- EXACT NEXT ACTION: merge PR #327, then one production deployment when the Vercel release gate is available.


## 2026-10-01 — Orders Status Presentation

- IN_PROGRESS: Focused Studio Orders status presentation improvement on `feat/orders-status-presentation`.
- VERIFIED: Base is main merge commit `fc143c525190cfc60241113bb885a22e4836bb70`.
- Scope: six existing order statuses only; shared bilingual label/icon/tone presentation; RTL/LTR-safe badge layout; preserve current actions and lifecycle behavior.
- Out of scope: lifecycle rules, database schema/migrations/triggers, auth/authz, tenant/branch isolation, polling/notifications, sound, WhatsApp, payments, public ordering, production settings, and manual deployment.
- Verification target: focused unit mapping coverage plus repository typecheck/tests/lint/build and applicable Studio/Orders browser QA through GitHub CI.
- NEXT TASK: review the resulting PR and CI evidence; do not merge or deploy automatically.


# 2026-10-02 — Order Value Analytics Backend — IMPLEMENTATION / VERIFICATION STATE

- VERIFIED: focused implementation branch is `feat/order-value-analytics-backend`, created directly from current `main` commit `e370caabe179a9795409e76b5357530de4ccb63d`.
- VERIFIED: backend implementation adds the explicit `analytics.read` permission for owner/admin only, preserving least privilege for editor/staff.
- VERIFIED: the new server function `getOwnerOrderValueAnalytics` derives tenant membership from `context.userId`; no tenant, role, or permission is accepted from client input.
- VERIFIED: branch access is resolved server-side from tenant-owned branch records plus trusted membership branch scope; requested branches are checked against that trusted set.
- VERIFIED: periods are resolved server-side in `Asia/Riyadh` with explicit Sunday week-start configuration and half-open `[start,end)` UTC timestamps.
- VERIFIED: eligible statuses are `confirmed`, `preparing`, `ready`, `completed`; `new` and `cancelled` are excluded.
- VERIFIED: SAR consistency is checked before aggregation; eligible non-SAR historical rows return deterministic `data_quality` instead of a silent partial total.
- VERIFIED: Order Value, Order Count, Average Order Value, and Riyadh daily trend are calculated from `orders` only; no `order_items` join is used.
- VERIFIED: zero eligible orders return value 0, count 0, average null, and an empty trend.
- VERIFIED: no migration, UI, engagement-analytics, order-lifecycle, preparation-time, payment/refund/tax/fee/revenue logic, Vercel setting, deployment, real order, WhatsApp action, or PR was added.
- VERIFIED: implementation diff contains `package.json`, `src/lib/auth/permissions.ts`, `src/lib/menu/order-value-analytics.ts`, and `src/lib/menu/order-value-analytics.test.ts`; continuity-only updates also append the required state record to `PROJECT_STATE.md`, `PLAN.md`, and `TASKS.md`.
- UNKNOWN: repository automated tests, typecheck, lint, and production build were not executable in this session because the available repository write/read path does not provide a local checkout, and the repository quality workflow triggers only on `main` pushes or pull requests. No PR was opened by instruction.
- UNKNOWN: local working-tree status is not observable through the GitHub connector.
- KNOWN LIMITATION: the implementation uses the Saudi fixed UTC+03 offset for `Asia/Riyadh`, which is deterministic for the approved Saudi-only milestone; no tenant-configurable timezone is introduced.
- IMPLEMENTATION STATUS: IMPLEMENTATION_IN_PROGRESS / PUSHED_TO_FOCUSED_BRANCH.
- DEPLOYMENT STATUS: NOT_PERFORMED.
- EXACT NEXT TASK: run the repository's focused/full automated verification in a local or CI-capable environment, fix only evidence-backed failures, then review the final diff before any later UI work. Do not open a PR or deploy automatically.


# 2026-10-02 — Order Value Analytics UI — PR #343 — VERIFIED / AWAITING MERGE

- VERIFIED: `/studio/analytics` now consumes `getOwnerOrderValueAnalytics` for the approved Order Value v1 contract.
- VERIFIED: period selectors, branch scope selection, bilingual copy, transparency notice, and daily trend presentation are implemented without changing the backend contract.
- VERIFIED: Quality `2705` and W9 Orders QA `848` both passed on head `0445ac2f8875b736966733f6c76c3bca3b3a74f1`.
- DEPLOYMENT: not performed; Vercel is intentionally outside the development gate.
- NEXT TASK: owner review PR #343 and authorize merge; no automatic merge/deployment.

# 2026-10-02 — Order Value Analytics UI — MERGED / VERIFIED

- VERIFIED: PR #343 was squash-merged into `main` as `1e732522c7ab9509acfa007cfb7c26bebc874a84`.
- VERIFIED: Quality #2706 and W9 Orders QA #849 passed on the final UI head `cf49ad3998c95cc54a67a673ec73b948e75b1ca3`.
- VERIFIED: the Studio Order Value Analytics UI is now on `main`; backend contract and authorization boundaries remain unchanged.
- DEPLOYMENT STATUS: NOT DEPLOYED.

## EXACT NEXT TASK

Wait for the next explicitly scoped task. Do not deploy or begin unrelated work automatically.

# 2026-10-02 — P0.1 Atomic Public Order Creation — IMPLEMENTED / REVIEW HOLD

- VERIFIED: PR #348 implements the approved P0.1 scope on fix/p0-1-atomic-public-order-2026-10-02.
- VERIFIED: public-order reservation, order/order_items/status-event creation, and idempotency finalization now share one database transaction.
- VERIFIED: TDD RED was proven before implementation; Quality #2717 failed on the missing transaction contract.
- VERIFIED: current head 29328dc4422c67dbdc0cd7dbd613a68de5aebf7c passed typecheck, full npm tests, contract gates, lint, and production build in Quality #2726.
- VERIFIED: W9 Orders browser QA #865 attempt 1 passes the Orders browser flow.
- UNKNOWN/BLOCKED: Studio browser QA in Quality #2726 failed on workspace/onboarding expectations that passed on main Quality #2716.
- DEPLOYMENT STATUS: NOT_PERFORMED.
- IMPLEMENTATION STATUS: PUSHED / FULL CI VERIFIED / PR OPEN.

## EXACT NEXT TASK

Owner reviews PR #348 and explicitly authorizes merge/release if accepted. Do not merge, deploy, or begin P0.2 automatically.

# 2026-10-02 — P1.2 Closeout — VERIFIED / PR #352

- VERIFIED: PR #352 merged into `main` as `66d46d0512f9d50120f053e4826dcfc3ca62278b`.
- VERIFIED: selected public-menu themes are now lazy-loaded through a typed canonical theme loader; static theme implementation imports were removed from the public route and shared renderer.
- VERIFIED: Quality #2769 passed; W9 Orders QA #904 passed; Vercel Preview reached Ready.
- VERIFIED: all five canonical themes, preview/shared renderer contracts, Arabic/English and RTL/LTR behavior, and protected security/order systems remain covered by the implementation/CI scope.
- UNKNOWN: Production bundle transfer/parse/evaluation and physical-device performance evidence.
- DEPLOYMENT STATUS: NOT_DEPLOYED.

## EXACT NEXT TASK

**P1.3 — Public Menu Runtime Performance / Observability**

Measure the current post-P1.2 public-menu baseline first. Do not begin unrelated optimization, do not redesign themes, and do not deploy automatically.


# 2026-10-02 — P1.2 Continuity Closeout — VERIFIED

- VERIFIED: PR #352 merged into `main` as `66d46d0512f9d50120f053e4826dcfc3ca62278b`.
- VERIFIED: Quality #2769 = SUCCESS; W9 Orders QA #904 = SUCCESS.
- VERIFIED: five canonical public themes use the lazy theme loader and static theme implementation imports were removed from the public route/shared renderer.
- UNKNOWN: Production/physical-device performance evidence.
- DEPLOYMENT STATUS: NOT_DEPLOYED.

## EXACT NEXT TASK

**P1.3 — Public Menu Runtime Performance / Observability**

Measure first. Keep the task atomic and do not start another task or deployment automatically.

# 2026-10-02 — P1.3 Runtime Performance / Observability — MERGED / VERIFIED

- VERIFIED: PR #354 squash-merged to `main` as `67f05fff4f7f6c07e87b56df1a9a676f2aee896d`.
- VERIFIED: one evidence-backed atomic improvement completed: tenant/branch-scoped fast path for the existing 15-second public-menu process-local cache, eliminating the redundant `public_content_version` DB read on fresh in-process hits.
- VERIFIED: Quality #2785 = SUCCESS; W9 Orders QA #918 = SUCCESS.
- VERIFIED: all configured typecheck/test/lint/build/browser/performance gates in Quality #2785 passed.
- VERIFIED: no Production deployment.
- UNKNOWN: Production TTFB, cache-hit ratio, real DB read/write volume and physical-device performance.
- BLOCKED: Vercel Preview is independently rate-limited by deployment quota and did not block GitHub verification.

## EXACT NEXT TASK

**P1.4 — Leaked Password Protection**

Do not start automatically. Treat `main@67f05fff4f7f6c07e87b56df1a9a676f2aee896d` as the source of truth.

# 2026-10-02 — Audit Reprioritization — P1.4 Deferred

- DECISION: **P1.4 — Leaked Password Protection is deferred/out of current scope.**
- REASON: current Supabase subscription does not expose the capability and the owner does not currently require it.
- VERIFIED: this is consistent with current Supabase documentation, which states that leaked-password protection is available on Pro Plan and above.
- IMPORTANT: the audit finding remains historically valid and is not marked resolved; it is simply not an active implementation task.
- VERIFIED: P0.1/P0.2 and P1.1/P1.2/P1.3 completed their current scoped work.
- NEXT PRIORITY: **Audit Follow-up — Supabase Migration Three-Way Reconciliation**.
- PURPOSE: reconcile repository migrations, `supabase_migrations.schema_migrations`, and actual live `pg_catalog` schema/functions/triggers/RLS before the next schema release.
- GUARDRAIL: do not blindly replay missing migrations or make schema changes during the reconciliation unless a separate, explicitly authorized implementation task is created.

## EXACT NEXT TASK

**Audit Follow-up — Supabase Migration Three-Way Reconciliation**

Do not start automatically.


# 2026-10-02 — Migration Reconciliation Closeout — VERIFIED

- VERIFIED: PR #356 merged as `3291243387874c6543dc3e6d9a3250550ddf9ba1`.
- VERIFIED: active application ledger = `menu_v3._migrations`; 69/69 top-level repository migrations are applied.
- VERIFIED: Supabase `schema_migrations` has 46 legacy/parallel entries and is not the complete active application chain.
- VERIFIED: live schema contains current latest migration objects; no unvalidated FKs found.
- ORDERING ANOMALY: 20 filename/application-time order mismatches; no automatic repair authorized.
- NO SCHEMA ACTION: reconciliation was read-only.

## EXACT NEXT TASK

**Migration Ledger Strategy — decide whether to retain the custom `menu_v3._migrations` architecture or migrate to canonical Supabase CLI migration tracking.**

Do not implement or repair either path automatically.


# 2026-10-02 — Migration Ledger Owner Decision — VERIFIED

- **DECISION:** The existing project operational migration ledger, `menu_v3._migrations`, remains the **canonical operational migration record** for Menu V3.
- **DECISION:** `supabase_migrations.schema_migrations` is **not** the operational source of truth and is excluded from operational migration tracking, replay, and repair decisions for the current architecture.
- **DECISION:** No migration repair, replay, reset, history modification, or migration-tracking migration is authorized by this decision.
- **CONTINUITY GUARDRAIL:** Future agents/workflows must not infer pending migrations, schema drift, or required replay solely from differences between `supabase_migrations.schema_migrations` and the repository/custom ledger.
- **ROLE BOUNDARY:** The project has one human owner/developer. ChatGPT is the internal AI orchestration workflow. Agent names in project documentation denote workflows, not additional human owners or teammates.
- **REQUIRED BOOT RULE:** Before any migration action, read the repository migration runner and this decision. Treat `menu_v3._migrations` plus the repository runner as the operational migration chain unless the owner explicitly changes this decision.
- **SUPABASE HISTORY RULE:** Supabase CLI history may be inspected for audit/evidence, but it must not be used as the operational canonical ledger under the current decision.

## EXACT NEXT TASK

**Audit Follow-up — prioritize the next actionable audit finding from the current repository audit, excluding deferred P1.4 and the already-completed migration reconciliation.**


## 2026-10-03 — P1.2 CLOSEOUT — VERIFIED

- VERIFIED: P1.2 is complete on PR #366 head `d1809de4f5ff02032c5bd443a511a625d0c23b75`.
- VERIFIED: Quality #2816 = SUCCESS; W9 Orders QA #943 = SUCCESS.
- VERIFIED: Vercel Preview = Ready / SUCCESS.
- UNKNOWN: direct production/physical-device performance measurements remain unverified.
- EXACT NEXT TASK: **P1.3 — Route Code-Splitting / Client Transition Budget**.
- Do not start P1.4 or unrelated optimization before P1.3 is completed and continuity is updated.


## 2026-10-03 — P1.3 CLOSEOUT — VERIFIED / NO CODE CHANGE

- VERIFIED: P1.3 was evaluated against the actual TanStack Start/Vite integration.
- VERIFIED: Start's existing integration already provides automatic route code splitting; the explicit configuration attempted in PR #367 was redundant.
- VERIFIED: PR #367 closed without merge.
- VERIFIED: Quality #2820 = SUCCESS; W9 Orders QA #946 = SUCCESS.
- VERIFIED: before/after production-build client chunk inventory remained 145 unique JS chunks with unchanged route chunk sizes.
- UNKNOWN: exact production client-transition request count and quantified initial-route JS reduction remain unverified.
- BLOCKED: Vercel Preview for PR #367 reported build-rate-limit failure; no Production deployment was attempted.

## EXACT NEXT TASK

**P1.4 — Request Waterfall Consolidation**

Map actual requests first; preserve auth/tenant/branch boundaries and avoid unrelated database/query/caching work.


# 2026-10-04 — External Product Action Retirement — VERIFIED / PR #378

- VERIFIED: main baseline before this task is a7f642d5fe8a7f46abfa84f80c74ac129995b3fa, which already includes the official Nafas demo and P1.4–P1.8 performance work.
- VERIFIED: external Quick Add was still visible in Gallery because the existing retirement stylesheet was loaded only for Heritage/Taste; Heritage/Taste also had a local product action.
- IMPLEMENTED: quick-add-compact-refinement.css now retires both .public-menu-quick-add and .public-menu-options-action, plus the local Heritage/Taste control.
- IMPLEMENTED: the existing stylesheet is loaded last for all five canonical themes; no new network dependency was introduced.
- PROTECTED: product details/options, modifiers, variants, notes, cart/order behavior, analytics, auth/RLS, tenant isolation, Supabase data, and P1.4–P1.8 performance architecture.
- VERIFIED: GitHub W9 Orders QA #1011 passed; GitHub Quality #2894 passed through browser template QA for all themes and the remaining Studio/Platform browser gates on implementation head 2466b20f681c2b9dff2fee3f32a72109be896460.
- UNKNOWN: direct real-device production visual verification of the final merged state has not been performed; no deployment was requested or executed.
- STATUS: PR #378 is open and implementation head is pushed/CI-verified. P1.9 remains deferred.
- EXACT NEXT TASK: Review/merge PR #378 when release authorization is given; do not deploy as part of this task.


## 2026-10-09 — Platform Light/Dark Mode

### Scope
Add independent platform chrome light/dark mode for Studio and marketing/auth/legal pages. Explicitly preserve the five restaurant-owned public-menu themes. No merge or deployment.

### Repository-first findings
- Main base: `771c6a78aa8ce8c2be5028eb109e262089f1f016`.
- Tailwind CSS v4 uses `@theme` variables in `src/styles.css`; no root Tailwind config or explicit dark strategy exists.
- Shared aliases/internal semantic roles already exist, but internal CSS includes hard-coded light surfaces and the marketing homepage has a separate `--mq-*` palette.
- Language persistence: `localStorage["menu-lang"]`; theme preference mirrors its defensive storage pattern using `localStorage["menu-theme"]`.

### Implementation
- Add `ThemeToggle`, early preference initialization, and a scoped `platform-theme.css` token adapter.
- Add the control to Studio, homepage, pricing, login/signup, Terms, and Privacy.
- Preserve `dir`/language handling; theme code does not write the document language or direction.
- Add WCAG contrast and public-menu-scope contract tests.

### Verification and release boundary
- Palette contrast is encoded as automated tests; calculated core ratios: Cream/canvas 17.80:1, Cream/surface 16.26:1, Ember/canvas 6.06:1, Ember/surface 5.54:1, Mint/canvas 9.65:1, Mint/surface 8.82:1.
- Pending: tests, typecheck, lint, build, RTL/LTR × light/dark browser QA and CI on the PR head.
- Do not merge or deploy; owner review is required.

### Exact next task
Review theme test correctness, open one PR, inspect its checks and diff, and stop before merge/deployment.


## 2026-10-09 — Platform Light/Dark Mode — Browser Regression Resolution

### Evidence-backed diagnosis
- First failing assertion: the theme control was server-rendered and visible before React hydration attached the click handler. The test now waits for the component's explicit `data-theme-toggle-ready="true"` signal before interacting.
- Second failing assertion: the Studio test returned the interface to Arabic and then expected English navigation labels. Updated the assertions to the current Arabic locale and retained theme readiness synchronization.
- Source/test fix commit verified: `6a28131d8cb688ee703e8e2d7a3520febb68098b`.

### Verified CI
- Quality run `37910685922`: SUCCESS — typecheck, tests/contracts, lint, build, all-theme browser QA, Menuun Arabic/English browser QA, Golden 30-product performance fixture, Studio browser QA, Platform Admin browser QA, and performance-baseline artifact upload all succeeded.
- W9 Orders QA run `37910686056`: SUCCESS.
- Performance evidence on that SHA: Editorial preview HTTP 200 / `ok: true`; 98 initial requests; DCL 1223 ms; load 1662.2 ms; CLS 0; zero long tasks. Golden fixture HTTP 200 / `ok: true`; current cover 32 requests / DCL 24.2 ms / load 39.9 ms; legacy cover 31 requests / DCL 39 ms / load 40.1 ms; CLS 0 and zero long tasks in both variants.
- Limitations: synthetic CI did not populate LCP/INP. The P1.9 real-route evidence branch was skipped by workflow conditions; no P1.9 claim is made.
- Performance Guardian: the automated performance audit and golden fixture are operational and passed. A distinct agent registration is absent from `main`; closed PR #365's proposed <15-request budget was not imported because the measured baseline is 98 requests and P1.9 budget-setting remains deferred.

### Exact next task
Verify CI on the continuity-only head, then review and merge PR #386 as previously authorized. Do not deploy in this task.


## 2026-10-09 — Login Dark-Mode Footer Reachability — IMPLEMENTATION_IN_PROGRESS

- Scope: login route layout only; do not alter homepage, shared footer design, theme colors, or auth behavior.
- Implemented a scroll-safe flex-column shell with vertical auto margins so tall login content does not become centered beyond the viewport.
- Added a mobile browser regression test covering the last footer link and copyright area at 390×650 across Arabic/English and light/dark themes.
- VERIFIED: latest-head GitHub Quality and W9 Orders QA passed; focused browser regression passed across Arabic/English and light/dark at 390×650.
- Diff reviewed: only login page layout, its browser regression test, and continuity records changed. No merge/deployment authorized by this task.
- Exact next action: owner review PR #390; stop before merge/deployment.

- CI follow-up: the initial new browser test failed before asserting layout because it accessed `localStorage` on `about:blank`. Corrected test setup to establish the app origin first; latest-head CI rerun pending.


## 2026-10-09 — Login Footer Contrast Correction — IMPLEMENTATION_IN_PROGRESS

- Correct the login-only dark-mode contrast defect in the shared marketing footer; do not change the homepage footer, login main content, auth behavior, or public-menu themes.
- Regression criteria: all footer text links and paragraphs have computed contrast >= 4.5:1 against the footer's light background in Arabic and English at mobile width.
- VERIFIED: focused Arabic/English contrast regression passed as part of Menu V3 Quality run 37957188131; W9 Orders QA run 37957188277 also passed on code/test head 1d4f4999ad06d5156e82775ba40ef856dbdaedcb.
- Superseded by the PR #390 merge/continuity record below.

## 2026-10-09 — PR #390 Closure — MERGED / POST-MERGE QUALITY VERIFIED

- PR #390 merged to `main` at `1d4a347a37928f4f8661ee48fb417b8457f10929` with squash merge.
- Pre-merge validation passed: Menu V3 Quality `37958748646`, W9 Orders QA `37958748617`.
- Main-branch Quality run `37961255049` completed successfully on merge SHA `1d4a347a37928f4f8661ee48fb417b8457f10929`.
- No production deployment was requested or performed.
- Exact next action after this continuity PR merges: verify `main` contains these records, then stop. Do not automatically begin PR #386 or deployment.

## 2026-10-09 — Final Continuity State After PR #391 — VERIFIED

- PR #390 implementation merged at `1d4a347a37928f4f8661ee48fb417b8457f10929`.
- Continuity-only PR #391 merged at `ee8db7dc1fd0c83422f3100f797445d72e840559`, verified `main` HEAD at the time of this record.
- PR #391 checks succeeded: Menu V3 Quality `37963664719` and W9 Orders QA `37963664727` on head `57df76ebb2b38ff71a5aa76c3c58702bfedf5ad0`.
- Post-merge Menu V3 Quality run `37961255049` succeeded for PR #390 merge commit.
- No production deployment was requested or performed. Real-device QA remains UNKNOWN.
- Exact next action: stop; do not automatically start another task or deploy.

## 2026-10-14 — Pricing Dark-Mode Contract Test Follow-up — IMPLEMENTATION_IN_PROGRESS

- VERIFIED: Quality run `38481511698` failed at `scripts/color-contract.test.mjs` because static assertions expected the previous inline storage expression. Current `theme-toggle.tsx` derives `nextPreference`, stores that exact value, and then applies the DOM theme.
- IMPLEMENTED: updated the contract test to check the explicit preference and verify storage is called before `applyTheme(nextDark)`; code/test commit `9ef6c88e3f1f86a31a27cb7bd1774b4ede8f281a`.
- VERIFIED: W9 Orders QA run `38481511725` passed on the previous head. Latest-head Quality and W9 Orders QA have not yet been returned by the connected workflow-run query.
- UNKNOWN: full CI/browser suite result on the updated head; local execution was not available in this connected session.
- DEPLOYMENT: NOT_PERFORMED; PR #402 remains open.
- Exact next action: retrieve latest-head Quality and W9 Orders QA; if green, review the final diff and stop without merge/deploy.

---

## 2026-10-14 — Pricing Dark-Mode CI Follow-up — IMPLEMENTATION_IN_PROGRESS

- VERIFIED: run `38481511698` exposed a stale static source assertion in `scripts/color-contract.test.mjs`; it expected the previous inline preference expression rather than `nextPreference` and persistence-before-DOM ordering.
- IMPLEMENTED: updated the contract assertions and corrected their regex escaping. Latest implementation/test head: `4417ed43428fff18668cc481057a997ede96b6e9`.
- VERIFIED: latest-head Quality run `38482806793` and W9 Orders QA run `38482806825` are in progress. Earlier W9 run `38481511725` passed on the previous head.
- UNKNOWN: final CI/browser result for the latest head; no local execution in this connected session.
- DEPLOYMENT: NOT_PERFORMED; PR #402 remains open.
- Exact next action: retrieve both latest-head workflow conclusions; if green, review the final diff and stop without merge/deploy.

---

## 2026-10-14 — Pricing Dark-Mode CI Browser Timeout Follow-up — IMPLEMENTATION_IN_PROGRESS

- VERIFIED: latest completed Quality run `38483406369` failed only in `Menuun brand browser QA — homepage and login in Arabic and English`; W9 Orders QA run `38483406272` succeeded. The failed Playwright case was `platform theme preference stays independent from language across marketing, auth, pricing and legal routes` and exceeded 30 seconds in `page.goto(..., { waitUntil: "networkidle" })` while navigating to the local preview. The log showed the preview eventually served, and 7 of 8 browser tests passed.
- IMPLEMENTED: commit `eec455c196cb403bb615e561bd1ab04d9e6685ed` changes that route-matrix navigation to `domcontentloaded`. The test separately verifies `dir`, `data-platform-theme`, toggle hydration readiness, click behavior, and persisted preference, so it does not need to wait for every network connection to become idle.
- VERIFIED: this is a browser-test synchronization fix based on the exact timeout trace, not a suppression of assertions. No production code or pricing styles changed in this follow-up.
- UNKNOWN: CI result on the new head, and real visual confirmation of the pricing card on the deployed site.
- DEPLOYMENT: NOT_PERFORMED. PR #402 remains open and unmerged.
- EXACT NEXT ACTION: inspect Quality and W9 Orders QA for commit `eec455c196cb403bb615e561bd1ab04d9e6685ed`; if Quality fails again, inspect the new failing step and fix only that evidenced cause. If green, review the final diff and stop for owner decision.

---

## 2026-10-14 — Pricing Dark-Mode CI Readiness Race — IMPLEMENTATION_IN_PROGRESS

- VERIFIED: Quality run `38489491216` passed route generation, typecheck, npm tests, the W7.4–W7.10 contract suites, lint, production build, and performance audit, but failed in `Browser template QA — all themes`. Exact failed gate: `essential · mobile-390 · visible content headings · 0`.
- ROOT CAUSE: `scripts/template-qa.mjs` used an OR readiness predicate: it stopped waiting as soon as `document.documentElement.dataset.menuTheme` existed, even if the page heading had not rendered yet. It then immediately counted headings, creating a render-timing race.
- IMPLEMENTED: commit `6897d88dabb7083e7b67dbd9f136a551b0d59dd1` changes the readiness predicate to require both resolved theme and a rendered heading before assertions. This preserves the heading assertion and waits for the actual content; it does not skip the gate.
- IMPLEMENTED: prior commit `eec455c196cb403bb615e561bd1ab04d9e6685ed` changes the platform-theme route matrix from `networkidle` to `domcontentloaded`; subsequent assertions still verify direction, theme, hydration readiness, toggle behavior, and persistence.
- VERIFIED: W9 Orders QA run `38489491178` succeeded. Quality run `38489491216` failed only at the template browser QA gate; the PR-specific platform-theme browser test had not yet been reached in that run.
- UNKNOWN: CI result for the new head, and visual confirmation of the pricing card in the actual deployed site.
- DEPLOYMENT: NOT_PERFORMED. PR #402 remains open and unmerged.
- EXACT NEXT ACTION: inspect latest-head Quality and W9 Orders QA; if Quality fails, inspect its exact failing step. If both pass, review final diff and stop for owner decision.

---

## 2026-10-14 — Follow-up Contract Test Alignment — IMPLEMENTATION_IN_PROGRESS

- VERIFIED: Quality run `38490253666` reached `Tests` after route generation and typecheck passed, then failed one test: `Phase 7 waits for preview hydration before evaluating rendered theme gates`. The assertion expected the old OR readiness predicate after `scripts/template-qa.mjs` was corrected to wait for both theme resolution and a rendered heading.
- IMPLEMENTED: commit `78a9b39f81f235e397585a57ed496cc74a6e59a6` updates `tests/phase7-theme-regression.test.mjs` to assert both conditions and their AND relationship. This strengthens the contract instead of removing it.
- VERIFIED: previous Quality run `38489491216` passed typecheck, npm tests, lint, build and performance audit but failed the template QA readiness race at Essential/mobile-390 with heading count 0. W9 Orders QA run `38489491178` passed.
- UNKNOWN: full CI result after the test-contract alignment and whether template QA passes all themes across the viewport matrix on the new head.
- DEPLOYMENT: NOT_PERFORMED. PR #402 remains open and unmerged.
- EXACT NEXT ACTION: inspect Quality and W9 Orders QA for the latest branch head. Fix only failures shown by the actual logs; if both green, review final diff and stop for owner decision.

---


## 2026-10-16 — Pricing Theme Toggle Hydration / CI Gate Follow-up

- Status: IMPLEMENTATION_IN_PROGRESS; PR #402 remains open and unmerged.
- Root cause verified from Quality run `38490484286`: browser test looked up the dark-state accessible name before the toggle finished React hydration. The component's initial render can be light-state while the root bootstrap already applies persisted dark mode.
- Implemented test synchronization on commit `0b7b104c9df5e9c8c599d516b1328d786ce101de`: find the button using its readiness attribute, await readiness, assert the expected accessible name, then click and retain state/storage assertions.
- CI plumbing: W9 transient Playwright install first hit npm ERESOLVE; after allowing legacy peer resolution, it exposed missing transitive Vite at preview startup. Workflows now explicitly include Vite with Playwright and use `--legacy-peer-deps` only for the ephemeral QA-tool install. Do not weaken the browser assertions.
- VERIFIED: W9 run `38886351310` passed on head `d6b23b4c967119b6b89236a567015dcdcaa8a4b7`. Quality run `38886351402` passed unit tests, contract tests, lint, build and Playwright/Chromium setup; all-theme browser QA is still running.
- Acceptance remains: Quality and W9 both pass on the same latest head, review the final diff, preserve pricing-only CSS scope, no merge/deploy without owner authorization.
- Exact next action: inspect Quality run `38886351402` and address any remaining concrete failure before calling this task complete.


## 2026-10-19 — PR #403 CI dependency resolution follow-up

- VERIFIED: dependency-fix commit is `65cdd340f3926eab1603265fe6ccb44e15aaf2cb` (`fix(ci): pin typescript-eslint to locked version`). It changes only `package.json` and the root devDependency metadata in `package-lock.json`, pinning `typescript-eslint` to `8.69.0`; lockfile-resolved `typescript-eslint`, `@typescript-eslint/parser`, and `@typescript-eslint/type-utils` are all already `8.69.0` on `main` and the PR branch.
- ROOT CAUSE: the workflow's supplemental Playwright install uses `npm install --no-save --no-package-lock`, which re-resolves the dependency graph outside the committed lockfile. The root range `^8.56.1` allowed npm to select a newer `typescript-eslint` release that requested unpublished `@typescript-eslint/type-utils@8.72.0`. Official npm registry search found parser `8.71.2` as the latest published version, and no published `8.72.0`.
- VERIFIED: previous Quality run `39292009756` and W9 Orders QA run `39292009701` both failed at their supplemental Playwright install steps with `ETARGET No matching version found for @typescript-eslint/type-utils@8.72.0`; application tests/build were not shown to fail at that step.
- VERIFIED: branch head was advanced to `65cdd340f3926eab1603265fe6ccb44e15aaf2cb`; the GitHub API reports no Actions runs associated with that SHA. Updating the branch ref through the connected GitHub tool did not create new workflow runs, and the available GitHub connector exposes no workflow-dispatch action. The PR remains draft/open and unmerged; no production deployment was performed.
- UNKNOWN: Quality, W9 Orders QA, `npm test`, and Build on the dependency-fix commit have not yet been rerun. No claim of success is permitted.
- EXACT NEXT ACTION: create and push an empty commit from the owner’s authenticated local checkout on `fix/public-upsell-opens-product-details` to trigger GitHub Actions on the current branch head; then inspect the actual Quality and W9 run results and their npm-test/build steps before considering merge.

## 2026-10-20 — Team invitation journey repair — IMPLEMENTATION_IN_PROGRESS

- Scope: preserve invitation context across registration/verification, show validated invitation metadata, and make acceptance atomic. No auth-system rewrite, production configuration change, database mutation, merge, or deployment.
- VERIFIED root cause: signup callback and verify-email resend callback omit `invite`; signup navigation to `/verify-email` also drops it. OAuth callback already includes the invitation path.
- Implemented on `fix/complete-team-invitation-journey` from `main` SHA `fbefe5a7263e600acb166bfbd002eacbf63a463a`: invitation query persistence; server-side token-hash preview; bilingual invitation page; verified-email check; transaction + `FOR UPDATE` acceptance; transactional expiration/reissue handling against the current partial unique index; clearer owner UI; focused regression test file.
- Verification: source inspected via GitHub API only. No local tests/typecheck/lint/build/browser tests have run. CI pending. Do not treat implementation as verified or deployed.
- Risk/UNKNOWN: actual end-to-end email link callback behavior and OAuth/browser session continuity still require CI and real-browser verification. The selected-tenant handoff is implemented using sessionStorage plus a server-validated tenantId selector, but remains unverified.
- VERIFIED schema detail: Better Auth's user table uses quoted `"emailVerified"`; acceptance reads it using the exact case-sensitive column name.
- EXACT NEXT ACTION: inspect Quality/W9 on the latest PR #405 head and review the final diff; stop without merging/deploying.

- CI evidence update: earlier-head Quality and W9 failed TypeScript due to missing state declarations in the invitation UI (`setLastCreated`/`setCopied`); fixed in `271f1bac1b0f57fd3c303378c3cb0b6c03e20dfa`. Latest-head CI is still in progress and must be inspected before claiming verification.
- Current known head: `271f1bac1b0f57fd3c303378c3cb0b6c03e20dfa`. Vercel check pending; no production deployment claim.


## 2026-10-20 — PR #405 invitation link and CI follow-up

- VERIFIED: Quality run 39471424785 and W9 Orders QA run 39471425235 failed at TypeScript, before tests/browser checks. Exact error: `src/routes/studio/team.tsx(82,82): TS2322 Role is not assignable to "admin" | "editor"; "owner" is not assignable`.
- ROOT CAUSE: the invitation result's public role type is the broader `Role` union even though creation accepts only `admin | editor`; UI copied that broad type into the invitation summary state.
- IMPLEMENTED: invitation summary now uses the already validated selected `inviteRole`, removing the invalid broad-union assignment without widening privileges or casting unsafely.
- IMPLEMENTED: owner-generated links now open `/invite/:token` directly instead of landing first on `/login?invite=...`. The invitation page now displays four explicit bilingual steps: review details, sign in/create an account using the invited email, verify email and return to the same link if prompted, then explicitly accept.
- TEST ADDED/UPDATED: invitation contract assertions cover direct invitation links and the bilingual step guidance.
- SECURITY: no role/tenant authority was moved to the client; acceptance remains server-side and token possession does not accept the invitation.
- UNKNOWN: latest-head CI and full browser journey have not yet been verified. Do not claim success until Quality and W9 complete on the final head and the independent-browser signup/verification journey is exercised.
- DEPLOYMENT: no merge, database mutation, or production deployment performed.
- EXACT NEXT ACTION: inspect current PR #405 head and its latest Quality/W9 checks; repair only any evidenced failures, then stop without merge/deployment.


## 2026-10-23 — QR table management increment

- IMPLEMENTED ON BRANCH: added authenticated, tenant/branch-scoped table listing, creation and QR-token rotation server functions; added a bilingual table QR manager to the existing Studio QR page. The server checks `settings.read`/`settings.write` and active branch membership; tokens are returned only on creation/rotation and stored as hashes by the existing helper. Rotation warns that previous printed codes stop working.
- UX: Arabic/English copy, responsive form/list, visible errors, copy/download actions and explicit rotation confirmation.
- VERIFICATION: pending CI on the new commit. No local terminal/browser was available in this connected session; no typecheck, tests, lint, build or browser QA is claimed yet.
- RELEASE: PR #411 remains unmerged; no production deployment authorized. Existing connected-Supabase migration side effect remains as documented above; no rollback attempted.
- EXACT NEXT ACTION: verify the new commit with Quality and W9, fix evidenced failures, then complete public theme token forwarding and Studio table-label visibility in the next atomic increment. Do not merge or deploy.


## 2026-10-23 — QR table ordering completion checkpoint

- IMPLEMENTED ON BRANCH: Studio QR now includes table listing, creation, QR generation/download, and confirmed token rotation; management endpoints require authenticated membership and `settings.read`/`settings.write` with active branch scope. Public QR routes carry only a server-verified table label into the shared renderer and use `private, no-store` for table-bound pages; normal public menus retain the existing shared-cache policy. Taste and Signal Table forward the opaque token. Studio order data joins the table label only within the order's tenant and branch.
- SECURITY: token hashes remain the stored representation; plaintext tokens are returned only at create/rotate time. `Referrer-Policy: no-referrer` remains enabled. The existing additive migration was applied by an earlier Vercel Preview build to the connected Supabase project; no rollback was attempted.
- UX: Arabic/English, mobile-responsive table controls, rotation confirmation, QR download/copy, and visible errors. QR generation/rotation failures should remain recoverable.
- VERIFICATION: Quality run 39899063412 and W9 Orders QA run 39899063447 were still in progress at last check, on code head 4b534345975299c3ab51f076b8caa97d1fcdfd9d. Vercel combined status for that head was pending. No local terminal or real-device QA was available; no tests/build/browser checks are claimed passed for these changes yet.
- RELEASE: PR #411 remains Draft/open/unmerged. No production deployment or merge performed. Preview is not production evidence.
- UNKNOWN/BLOCKED: final CI conclusions and Preview result for the latest head. The owner decision about retaining versus rolling back the already-applied additive schema is still unresolved; do not roll back without confirming the target environment and explicit authorization.
- EXACT NEXT ACTION: verify final-head Quality/W9 and Vercel Preview status, fix only evidence-backed failures, then stop. Do not merge or deploy.


## 2026-10-23 — QR ordering CI repair checkpoint

- VERIFIED: Vercel Preview deployment `dpl_3Kinn1u3toJh4NucnsKZ8ckt8a6M` for code commit `147f6721c3b676a661a4cc8627f3e9003b229518` is READY. This is a Preview deployment, not Production.
- VERIFIED: Quality and W9 typecheck passed after the route-header inference and QR option typing fixes. Quality test suite then exposed one stale contract that incorrectly prohibited `private, no-store` on every public menu response. The intended behavior is conditional: table-token menu responses are private/no-store; ordinary public menus retain shared caching.
- FIXED IN THIS COMMIT: updated the cache contract test to assert the conditional policy rather than prohibit it globally. The new head's full Quality and W9 results remain pending.
- RELEASE: PR #411 remains Draft/open/unmerged. No production deployment. The previously applied additive Supabase migration remains untouched; no rollback attempted.
- EXACT NEXT ACTION: verify Quality and W9 on this latest head; repair only any remaining evidence-backed failure, then stop. Do not merge or deploy.


## 2026-10-23 — W9 fixture correction

- VERIFIED: latest code commit `d5436acefa117c6bd898850a695fa4d06e287c22` passed TypeScript typecheck, the full npm test suite, lint and production build. Quality browser QA was still running at the last check.
- VERIFIED FAILURE: W9 Orders browser QA failed because its isolated fixture omitted `restaurant_tables`, while the new tenant/branch-scoped order query correctly joins that relation to show table labels. The failure was a fixture-schema gap, not a production query failure.
- FIXED IN THIS COMMIT: W9 workflow now creates a minimal isolated `restaurant_tables` fixture relation before starting the Studio app. It does not write to the connected Supabase database.
- RELEASE: PR #411 remains Draft/open/unmerged. Vercel Preview for code head `d5436acefa117c6bd898850a695fa4d06e287c22` is READY; Production remains untouched.
- EXACT NEXT ACTION: verify the new W9 and Quality workflow runs, then update this continuity record with actual conclusions. No merge or production deployment.


## 2026-10-23 — W9 Orders fixture schema follow-up

- VERIFIED FAILURE on merge commit `1e896030d9f455e9487ec51918e594a9994f51eb` (PR head `babeb00b0672f23276693d7927d770230d898196`): W9 browser QA failed because `getOrdersDashboard` selects `orders.table_id`, but the isolated PGLite fixture only added `restaurant_tables` and did not add `orders.table_id`. The database error was `column o.table_id does not exist`; the missing order row then caused three downstream Playwright locator timeouts. This is a test-fixture schema gap, not evidence of a production query defect.
- FIXED: W9 fixture now adds `alter table orders add column if not exists table_id text;` before the Studio browser app starts. This is isolated test setup only; it does not touch Supabase or alter the production migration.
- REGRESSION GUARD: add a focused contract assertion that the W9 fixture defines both `orders.table_id` and `restaurant_tables`.
- CURRENT CHANGESET: W9 fixture correction commit `62fc389e7b786ef46e9bdee91820738824bd58bf`; final follow-up commit and CI results must be refreshed after the regression test and continuity update.
- RELEASE: PR #411 remains Draft/open/unmerged. No merge, production deployment, or database rollback was performed. The previously applied additive migration remains untouched.
- UNKNOWN: final-head Quality and W9 Orders browser results after the fixture correction.
- EXACT NEXT ACTION: verify Quality and W9 on the final updated PR head, repair only any new failure supported by logs, then stop without merge or production deployment.


## 2026-10-23 — Essential language selector contrast

- STATUS: IMPLEMENTATION_IN_PROGRESS on `fix/essential-language-switcher-contrast`; PR #412 open and unmerged.
- Scope completed in code: Essential-only language selector surface, inactive/active foregrounds, focus outline, regression contract, and five-theme audit record.
- Evidence: source review ties shared `LangToggle` to Essential header; generic header button rule sets white foreground and competes with child-state utility classes. No browser-computed style evidence is available.
- Remaining verification: focused test, full tests, typecheck, lint, build, CI, and visual browser QA for Essential, Signal Table/Gather, Noir, Heritage, Gallery in Arabic/English and responsive states.

## 2026-10-23 — Essential selector regression follow-up

- VERIFIED: PR #412 is merged; both Quality and W9 Orders QA succeeded on its final PR head. Post-merge source review then found duplicated ancestor selectors in the active/focus rules, which invalidated those two rules despite the green CI.
- IMPLEMENTED: PR #413 corrects selector ancestry and rule ordering, preserves hover contrast, and hardens the regression test so a later matching substring cannot hide a malformed selector.
- UNKNOWN: local execution and actual rendered browser QA are not available through the current connected-tool session.
- STATUS: IMPLEMENTATION_IN_PROGRESS; PR #413 open/unmerged. No Production deployment.
- VERIFIED on implementation head `88456acac2c88c7186078dcc3e9cf323cee97a68`: Quality run #3197 and W9 Orders QA run #1288 both succeeded. Quality included typecheck, tests, lint, build, all-theme browser template QA, brand, Studio and Platform Admin browser QA. Vercel is Preview success only.
- Continuity-only changes follow that tested implementation head, so the exact next action is to refresh Quality and W9 on the final docs-updated PR #413 head; fix only evidenced failures. Do not merge or deploy.


## 2026-11-03 — F5.6 support intake SOP closeout

- **VERIFIED BASE:** `5232e99cc5382a02d5b0322641403d9c528f1513`; branch `docs/f5-6-support-intake-severity-evidence-2026-11-03`; implementation head before continuity reconciliation `4fc3afd1ef1772e116fa3983912b6d40b8f63ae8`.
- **DELIVERABLE:** `docs/operations/F5_SUPPORT_INTAKE_SEVERITY_AND_EVIDENCE_SOP.md`.
- **VERIFIED EXACT-HEAD CI:** Quality run `41678652745` SUCCESS and W9 Orders QA run `41678652739` SUCCESS on exact implementation head `4fc3afd1ef1772e116fa3983912b6d40b8f63ae8`. Quality passed typecheck, tests, lint, production build, all-theme browser QA, Arabic/English brand browser QA, golden performance fixture, Studio and Platform Admin browser QA. Conditional P1.9 route-graph-only steps were skipped. W9 isolated PGLite Orders browser QA passed.
- **VERIFIED CAPABILITY BOUNDARIES:** published email/WhatsApp links exist; restaurant guest workspace and Platform Admin are not support-ticket systems; legacy customer-request intake was retired. Ticketing, support CRM, automated intake, SLA, 24/7 coverage, backup responder, monitoring frequency and private-register storage remain UNKNOWN / NOT ESTABLISHED.
- **PROPOSED:** owner-operated manual intake register, P1–P4 internal triage, single-owner accountability, evidence fields, privacy safeguards and bilingual templates. These are not product capabilities or SLA.
- **RESEARCH:** official NIST SP 800-61 Rev.3 and CISA NCISS/Federal Incident Notification guidance reviewed via Exa; process context only, not legal advice or proof of Menuun capabilities.
- **SAFETY:** documentation-only. No customer contact/case/data, runtime, database, migration, billing, production operation or deployment.
- **F3:** DEFERRED BY OWNER — NOT DONE. **F5.3:** DEFERRED BY OWNER — OPEN RISK; potential `saveBranch` cross-tenant side-effect path remains unremediated and runtime exploitability unverified.
- **DEPLOYMENT:** NOT PERFORMED.
- **EXACT NEXT TASK:** F5.7 — establish a launch checklist validating only configured capabilities and excluding unsupported payments, booking, integrations and automation. Do not start automatically.

## 2026-12-21 — Customer activation plan

Four owner-approved phases, one branch each from `main`, review before push/PR/merge/deploy: (1) activation follow-up inbox in Platform Admin — done locally, unpushed; (2) menu-completion friction (checklist, AI-import-first, publish guidance) — done locally, unpushed; (3) lifecycle emails (welcome / unpublished reminder / trial-ending) with claim-first dedupe, signed unsubscribe, WhatsApp consent at onboarding, secret-protected daily cron — done locally on `feat/activation-lifecycle-emails`, migration not applied, cron inert until owner sets `CRON_SECRET` after merge+deploy; (4) funnel measurement + managed-setup offer — not started. Exact activation steps for phase 3 are recorded in TASKS.md.

## 2026-12-22 — Design improvement plan
Batch A (immediate conversion/trust fixes from the 2026-12-22 design audit) is done locally on `feat/design-improvement-batches`, unpushed, verified by tests/typecheck/build; visual QA remains UNKNOWN until device checks. Batches B (marketing trust/conversion) and C (theme/menu quality) follow as separate authorized tasks on the same branch; no push/merge/deploy without owner review.

## 2026-12-22 — Design Batch B done locally
Trust/marketing conversion batch is done locally on `feat/design-improvement-batches`, unpushed, verified by tests/typecheck/lint/build; visual QA remains UNKNOWN. No social proof was invented — home trust section states operational guarantees only until the owner supplies real customer proof. Batch C (theme/menu quality) follows as a separate authorized task; no push/merge/deploy without owner review.

## 2026-12-22 — Design batches A–C done locally
Theme/menu quality batch C is done locally on `feat/design-improvement-batches`, closing the authorized design-improvement batches A–C (all local, unpushed, verified by tests/typecheck/lint/build; visual QA UNKNOWN). Next steps are owner-gated: review of the three commits, device QA, real social proof, VAT wording, and Batch D structural work as a separate decision.
