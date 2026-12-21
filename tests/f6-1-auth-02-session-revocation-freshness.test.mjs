import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { bearer } from "better-auth/plugins";

// F6.1-AUTH-02 — session revocation freshness with Better Auth cookie cache.
//
// Behavioral proof against the INSTALLED better-auth (1.6.30) using an
// isolated in-memory adapter. The test instance mirrors the production
// session configuration from src/lib/auth/server.ts:
//   session.cookieCache: { enabled: true, maxAge: 300 }
//   cookie names __Host-grok-auth.session_token / .session_data
//   bearer plugin (Gate/preview bearer-session path)
// Revocation is simulated exactly the way Menuun's freeze/ban paths do it:
// deleting the session row(s) from the database
// (src/lib/menu/platform-subscriptions.ts, src/lib/menu/platform-users.ts).
// Password reset is configured with revokeSessionsOnPasswordReset: true,
// which deletes the same rows inside Better Auth.
//
// These tests CHARACTERIZE current behavior. They do not encode an
// owner-approved freshness policy; that decision is still open (see
// docs/security/F6_1_AUTH_02_SESSION_REVOCATION_FRESHNESS.md).

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

function makeAuth(db, maxAge = 300) {
  return betterAuth({
    secret: "auth02-isolated-test-secret-not-a-real-secret",
    baseURL: "http://localhost:8080",
    database: memoryAdapter(db),
    emailAndPassword: { enabled: true, requireEmailVerification: false },
    session: { cookieCache: { enabled: true, maxAge } },
    advanced: {
      cookies: {
        session_token: { name: "__Host-grok-auth.session_token" },
        session_data: { name: "__Host-grok-auth.session_data" },
      },
    },
    plugins: [bearer()],
  });
}

async function signUp(auth, email) {
  const res = await auth.api.signUpEmail({
    body: { name: "AUTH-02 Probe", email, password: "auth02-probe-password-123" },
    asResponse: true,
  });
  assert.equal(res.status, 200);
  const setCookies = res.headers.getSetCookie();
  const cookie = setCookies.map((c) => c.split(";")[0]).join("; ");
  const body = await res.json();
  return { setCookies, cookie, token: body.token };
}

function freshDb() {
  return { user: [], session: [], account: [], verification: [] };
}

test("AUTH-02: sign-in issues a session_data cache cookie with Max-Age=300", async () => {
  const db = freshDb();
  const auth = makeAuth(db);
  const { setCookies } = await signUp(auth, "cache-issue@example.com");
  const sessionData = setCookies.find((c) => c.startsWith("__Host-grok-auth.session_data="));
  assert.ok(sessionData, "session_data cookie must be issued");
  assert.match(sessionData, /Max-Age=300\b/);
  assert.equal(db.session.length, 1);
});

test("AUTH-02: revoked session remains usable from cookie cache until cache expiry", async () => {
  const db = freshDb();
  const auth = makeAuth(db);
  const { cookie } = await signUp(auth, "revoked-cached@example.com");

  const before = await auth.api.getSession({ headers: new Headers({ cookie }) });
  assert.equal(before?.user?.email, "revoked-cached@example.com");

  // Freeze/ban/password-reset revocation: delete the DB session row.
  db.session.length = 0;

  // Default getSession (the call shape Menuun's getSessionUser uses:
  // auth.api.getSession({ headers }) with no query) still authenticates
  // from the signed cookie cache. This is the measured stale window.
  const after = await auth.api.getSession({
    headers: new Headers({ cookie }),
    returnHeaders: true,
  });
  assert.equal(after.response?.user?.email, "revoked-cached@example.com");
  // The cached hit does not renew the cache cookie (refreshCache is off by
  // default and force-disabled for stateful deployments in 1.6.30), so the
  // stale window is bounded by the original 300s issuance, not sliding.
  const renewed = after.headers
    .getSetCookie()
    .filter((c) => c.startsWith("__Host-grok-auth.session_data="));
  assert.equal(renewed.length, 0);
});

test("AUTH-02: disableCookieCache forces authoritative DB validation after revocation", async () => {
  const db = freshDb();
  const auth = makeAuth(db);
  const { cookie } = await signUp(auth, "bypass@example.com");
  db.session.length = 0;

  const bypassed = await auth.api.getSession({
    headers: new Headers({ cookie }),
    query: { disableCookieCache: true },
  });
  assert.equal(bypassed, null);
});

test("AUTH-02: after cookie-cache expiry a revoked session is rejected", async () => {
  const db = freshDb();
  // Same mechanism, 1s cache so the expiry boundary is testable. The
  // production maxAge is 300s; only the bound changes, not the semantics.
  const auth = makeAuth(db, 1);
  const { cookie } = await signUp(auth, "expiry@example.com");
  db.session.length = 0;

  const withinWindow = await auth.api.getSession({ headers: new Headers({ cookie }) });
  assert.equal(withinWindow?.user?.email, "expiry@example.com");

  await new Promise((resolve) => setTimeout(resolve, 1200));

  const afterExpiry = await auth.api.getSession({ headers: new Headers({ cookie }) });
  assert.equal(afterExpiry, null);
});

test("AUTH-02: bearer-token session resolution is DB-authoritative after revocation", async () => {
  const db = freshDb();
  const auth = makeAuth(db);
  const { token } = await signUp(auth, "bearer@example.com");
  assert.ok(token);

  const before = await auth.api.getSession({
    headers: new Headers({ authorization: `Bearer ${token}` }),
  });
  assert.equal(before?.user?.email, "bearer@example.com");

  db.session.length = 0;

  // No session_data cookie rides along on the bearer path, so there is no
  // cache to serve: revocation is effective immediately. This preserves
  // the Gate/preview bearer-session behavior.
  const after = await auth.api.getSession({
    headers: new Headers({ authorization: `Bearer ${token}` }),
  });
  assert.equal(after, null);
});

test("AUTH-02 source contract: production config and revocation paths match the probe", async () => {
  const server = await read("../src/lib/auth/server.ts");
  const verify = await read("../src/lib/auth/verify.server.ts");
  const freeze = await read("../src/lib/menu/platform-subscriptions.ts");
  const ban = await read("../src/lib/menu/platform-users.ts");

  // The configuration the probe mirrors.
  assert.match(server, /session: \{ cookieCache: \{ enabled: true, maxAge: 300 \} \}/);
  assert.doesNotMatch(server, /refreshCache/);
  assert.match(server, /revokeSessionsOnPasswordReset: true/);

  // Menuun's single session-resolution chokepoint does not bypass the
  // cookie cache today; every authMiddleware server function inherits
  // the cached path. (Characterization, not a policy assertion.)
  assert.match(verify, /auth\.api\.getSession\(\{ headers \}\)/);
  assert.doesNotMatch(verify, /disableCookieCache/);

  // Freeze and ban revoke by deleting DB session rows — the exact
  // operation simulated above.
  assert.match(freeze, /delete from "session" where "userId" = \$\{data\.userId\}/);
  assert.match(ban, /delete from "session" where "userId" = \$\{data\.userId\}/);
});
