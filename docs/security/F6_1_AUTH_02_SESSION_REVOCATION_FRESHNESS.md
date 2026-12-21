# F6.1-AUTH-02 — Session Revocation Freshness (Measured Behavior & Decision Options)

**Status:** MEASURED LOCALLY — AWAITING OWNER FRESHNESS DECISION. No cache policy changed.
**Date:** 2026-12-21
**Base:** `main` `d310fa3f66a03950e8e3463da7bc8a23ea3ab8fc`
**Branch:** `feat/f6-1-auth-02-session-revocation-freshness` (local only; not pushed, no PR, no deployment)
**Installed library:** `better-auth@1.6.30` (package-lock; verified in `node_modules` after `npm ci`)
**Tests:** `tests/f6-1-auth-02-session-revocation-freshness.test.mjs` (registered in `npm test`)

## 1. Question

Menuun configures Better Auth with `session.cookieCache: { enabled: true, maxAge: 300 }`
(`src/lib/auth/server.ts`). When a session is revoked server-side — account
freeze, platform ban, or password reset — how long can the revoked session
still authenticate, and which call paths are affected?

## 2. Discovery (VERIFIED from source)

- **Single session-resolution chokepoint:** `getSessionUser()` in
  `src/lib/auth/verify.server.ts` calls `auth.api.getSession({ headers })`
  with **no query**, so `disableCookieCache` is never set. `requireUserId()`
  wraps it, and `authMiddleware` (`src/lib/auth/middleware.ts`) wraps that.
  88 `.middleware([authMiddleware])` usages across 33 files under `src/`
  therefore inherit the cookie-cached path, including platform-admin,
  billing, team, owner, and order server functions.
- **Revocation operations delete DB session rows:**
  - Account freeze: `setPlatformAccountFrozen`
    (`src/lib/menu/platform-subscriptions.ts`) sets `user.banned` and runs
    `delete from "session" where "userId" = ...` in the same transaction.
  - Platform ban: `setPlatformUserBan` (`src/lib/menu/platform-users.ts`)
    does the same delete (not transactional with the ban update).
  - Password reset: `revokeSessionsOnPasswordReset: true`
    (`src/lib/auth/server.ts`); Better Auth deletes the user's sessions.
  - Sign-out (client `authClient.signOut()` via `src/lib/auth/client.ts`)
    deletes the current session server-side and clears cookies on that
    device.
- **No per-request banned check:** application code does not re-check
  `user.banned` during session resolution; freeze/ban enforcement relies on
  session deletion (plus Better Auth sign-in checks). A stale cached session
  therefore also carries stale `banned=false` user data.
- **Better Auth internal sensitive endpoints are already authoritative:**
  in installed 1.6.30, `sensitiveSessionMiddleware` /
  `getAuthoritativeSessionFromCtx` force `disableCookieCache: true` for
  stateful deployments (change password, revoke sessions, update/delete
  user, admin plugin routes, etc.). The stale window applies to Menuun's
  own server functions, not to those library endpoints.
- **No sliding renewal:** `refreshCache` is not configured. In 1.6.30 it
  defaults to `false` and is force-disabled when a database is configured,
  so a cached hit does not re-issue/extend the cache cookie.
- Session lifetime defaults (not set in Menuun source): `expiresIn` 7 days,
  `updateAge` 24h, per installed 1.6.30 `create-context`.

## 3. Measured behavior (VERIFIED, isolated tests)

Method: real installed `betterAuth` + in-memory adapter, mirroring the
production session config (cookieCache 300s, production cookie names, bearer
plugin). Revocation simulated by deleting the DB session row — the exact
operation freeze/ban perform. No production account or session was touched.

| # | Scenario | Result |
|---|---|---|
| 1 | Sign-in cookie issuance | `__Host-grok-auth.session_data` issued with `Max-Age=300` |
| 2 | DB session deleted, then default `getSession({ headers })` (Menuun's call shape) | **Still authenticates** from cookie cache; no cache-cookie renewal issued |
| 3 | Same, with `query: { disableCookieCache: true }` | Returns `null` immediately (authoritative DB check) |
| 4 | Cache expiry boundary (1s cache variant, same mechanism) | Authenticates within window; **rejected after expiry** once DB row is gone |
| 5 | Bearer-token resolution after DB deletion | Returns `null` immediately — no cache cookie on that path (Gate/preview behavior preserved) |
| 6 | Source contract | Production config, chokepoint call shape, and freeze/ban deletes match the probe assumptions |

**Conclusion (VERIFIED):** after freeze, ban, or password-reset revocation, a
previously issued cookie pair can keep authenticating Menuun server
functions for **up to 300 seconds from cache issuance** (not from revocation,
and not sliding). The bound is the remaining cache lifetime at revocation
time, so the typical window is shorter; the worst case is ~5 minutes.
Bearer-token requests and Better Auth's own sensitive endpoints are not
affected.

## 4. Impact (INFERRED)

- A frozen/banned owner or team member could continue reading and mutating
  tenant data through Studio server functions for up to ~5 minutes after
  the platform action, if they hold a fresh cache cookie. Downstream
  authorization (membership, subscription state) is still evaluated per
  request against the database, so the stale element is identity/session
  validity and cached user fields, not tenant authorization.
- After password reset (e.g. account-takeover response), other devices'
  sessions may remain usable for the same bounded window.
- Severity remains MEDIUM: bounded, non-sliding, requires a legitimately
  issued cookie pair; no cross-tenant or privilege escalation was shown.

## 5. Decision options for the owner (PROPOSED — none implemented)

| Option | Freshness guarantee | Cost / risk |
|---|---|---|
| **A. Accept 300s bound** | Revocation effective ≤300s from cache issuance | Zero code/perf cost. Freeze/reset are not immediate; must be documented as accepted policy. |
| **B. Disable cookie cache globally** (`enabled: false`) | Immediate revocation everywhere | Every authenticated server function adds a DB session lookup (88 middleware usages). Simplest and strongest; latency/DB load increase is UNMEASURED in production. |
| **C. Bypass cache on sensitive paths only** (`disableCookieCache: true` via a `requireFreshUserId` variant for platform-admin, billing, team/role, account, and mutation-heavy owner functions) | Immediate for classified sensitive operations; reads may stay stale ≤300s | Classification must be maintained; a missed route silently keeps the stale window. More code, targeted perf cost. |
| **D. Reduce `maxAge` (e.g. 60s)** | Revocation effective ≤60s | Still not immediate; more DB lookups than today. Arbitrary bound unless tied to a stated requirement. |

**Recommendation (PROPOSED):** Option **B** while the product is
pre-commercial and request volume is low — one config change, immediate
freeze/reset semantics, no route classification to maintain — *provided* a
local load/latency sanity check shows the extra session lookup is acceptable
on the Studio hot paths. If that check fails, fall back to **C** with an
explicit sensitive-route inventory. Option A is defensible only as a
conscious, documented acceptance.

Note: `cookieCache.version` callbacks were considered and rejected as a
revocation mechanism — the callback only sees cookie-carried session/user
data, so it cannot observe a DB-side revocation without a lookup, which
defeats the cache.

## 6. Verification performed

- `npm ci --no-audit --no-fund` — 403 packages installed; `better-auth@1.6.30` confirmed.
- Focused AUTH-02 tests: 6/6 pass (see §3).
- Related auth/session tests, typecheck, and lint: recorded in the session
  continuity update (`PROJECT_STATE.md`) with exact commands/results.
- No production account/session mutation, no schema/RLS/migration change,
  no secret exposure, no push/PR/merge/deployment.

## 7. Limitations (UNKNOWN)

- Production latency/DB-load impact of options B/C/D is unmeasured.
- Behavior was proven against the installed library with an in-memory
  adapter, not against production PostgreSQL/Supabase or a real browser;
  the cookie-cache code path is adapter-independent, but production
  `Set-Cookie` attributes remain AUTH-05 territory.
- Whether Better Auth blocks *new sign-ins* for banned users in Menuun's
  exact plugin configuration was not exercised; it does not affect the
  measured stale-cache window.

## 8. Owner decision (2026-12-21) — Option A accepted

The owner explicitly selected **Option A: accept the 300-second bound**.
This is a conscious, documented acceptance of the measured behavior:
account freeze, ban, and password-reset session revocation take effect
for cookie-cached sessions within the remaining cookie-cache lifetime
(max 300s from cache issuance, non-sliding), not immediately. No cache
policy, application code, or auth configuration changes. The regression
tests in §3 now pin this accepted guarantee; any future change to
`maxAge`, cache enablement, or bypass behavior must update this record
and the tests together. Revisit triggers: commercial launch, real
customer data, a freeze/ban incident where the window matters, or a
Better Auth upgrade.

## 9. Exactly one next task

Owner review of this local branch, then — only with explicit owner
approval — push and open one consolidated PR for AUTH-02 (tests + docs)
so Quality and W9 run on the exact PR head. No merge or deployment
without separate owner approval. AUTH-03, F6.2, F3, and F5.3 are not
started by this task.
