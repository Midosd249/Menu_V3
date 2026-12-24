import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { buildMarketingFunnelSummary } from "../src/lib/menu/marketing-funnel-core.ts";
import { deriveMenuCompletion } from "../src/lib/menu/completion.ts";
import { parseShowcaseSlugs, DEFAULT_SHOWCASE_SLUGS, SHOWCASE_DISPLAY_NAMES } from "../src/lib/menu/live-showcase-core.ts";
import { SECURITY_HEADERS } from "../src/lib/security-headers.ts";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(ROOT, path), "utf8");

// --- Item 1: first-party marketing funnel, no provider, no personal data ---

test("marketing funnel summary aggregates sessions and CTA sources", () => {
  const summary = buildMarketingFunnelSummary(
    [
      { eventType: "page_view", source: null, sessions: 100, events: 100 },
      { eventType: "cta_click", source: "hero_self", sessions: 20, events: 25 },
      { eventType: "cta_click", source: "pricing_plan", sessions: 5, events: 5 },
      { eventType: "managed_quote_click", source: "hero_managed", sessions: 8, events: 8 },
      { eventType: "signup_completed", source: null, sessions: 10, events: 10 },
      { eventType: "bogus_event", source: null, sessions: 999, events: 999 },
    ],
    30,
  );
  const byEvent = Object.fromEntries(summary.stages.map((s) => [s.event, s]));
  assert.equal(byEvent.page_view.sessions, 100);
  assert.equal(byEvent.cta_click.sessions, 25);
  assert.equal(byEvent.cta_click.events, 30);
  assert.equal(byEvent.signup_completed.shareOfPageViewSessions, 0.1);
  assert.equal(summary.ctaSources[0].source, "hero_self");
  assert.equal(summary.ctaSources.length, 3);
});

test("funnel recording stores only a hashed session and closed enums", () => {
  const server = read("src/lib/menu/marketing-funnel.ts");
  assert.match(server, /crypto\.subtle\.digest\("SHA-256"/);
  assert.match(server, /insert into marketing_funnel_events/);
  assert.doesNotMatch(server, /userAgent|ip_address|email|phone/);
  const migration = read("migrations/20261027090000_growth_funnel_and_sample_menu.sql");
  assert.match(migration, /CREATE TABLE IF NOT EXISTS menu_v3\.marketing_funnel_events/);
  assert.match(migration, /ENABLE ROW LEVEL SECURITY/);
  assert.match(migration, /REVOKE ALL ON TABLE menu_v3\.marketing_funnel_events FROM anon, authenticated/);
  // No third-party analytics anywhere in the new code.
  for (const path of ["src/lib/menu/marketing-funnel.ts", "src/lib/menu/marketing-funnel-core.ts"]) {
    assert.doesNotMatch(read(path), /gtag|plausible|posthog|google-analytics|mixpanel|segment/i);
  }
  // Wired into the real surfaces, and readable only by the platform admin.
  assert.match(read("src/routes/index.tsx"), /trackMarketingEvent\(\{ event: "page_view", page: "home"/);
  assert.match(read("src/routes/login.tsx"), /event: "signup_completed"/);
  assert.match(read("src/routes/onboarding.tsx"), /event: "workspace_created"/);
  assert.match(server, /requirePlatformAdmin/);
});

// --- Item 2: seeded sample menu, deletable/replaceable ---

test("sample menu is labelled, seeded only into an empty workspace, and deletable alone", () => {
  const sample = read("src/lib/menu/sample-menu.ts");
  assert.match(sample, /مثال: مشروبات/);
  assert.match(sample, /is_sample\)\s*\n?\s*values/);
  assert.match(sample, /existing\[0\]\?\.categories/);
  assert.match(sample, /delete from products where tenant_id = \$\{member\.tenant_id\} and is_sample = true/);
  assert.match(sample, /delete from categories where tenant_id = \$\{member\.tenant_id\} and is_sample = true/);
  const provisioning = read("src/lib/menu/self-serve-provisioning.ts");
  assert.match(provisioning, /seedSampleMenu\(sql, result\[0\]\.tenant_id\)/);
  assert.match(provisioning, /sample menu seed failed/);
  const checklist = read("src/components/studio-activation-checklist.tsx");
  assert.match(checklist, /data-sample-menu-banner/);
  assert.match(checklist, /deleteSampleMenu\(\)/);
  assert.match(checklist, /استبدله بمنيوّي/);
});

test("completion: sample unlocks preview/publish but never counts as the real menu", () => {
  const base = {
    tenant: { nameAr: "مطعم", logoUrl: "", coverUrl: "", isPublished: false },
    branches: [{ isActive: true }],
  };
  const sampleOnly = deriveMenuCompletion({
    ...base,
    categories: [{ isActive: true, isSample: true }],
    products: [{ isAvailable: true, isSample: true }],
  });
  assert.equal(sampleOnly.hasSampleMenu, true);
  assert.equal(sampleOnly.menuEmpty, true);
  assert.equal(sampleOnly.steps.find((s) => s.key === "menu").state, "current");
  assert.equal(sampleOnly.steps.find((s) => s.key === "preview").state, "current");
  assert.equal(sampleOnly.publishReady, true);

  const real = deriveMenuCompletion({
    ...base,
    categories: [{ isActive: true, isSample: false }],
    products: [{ isAvailable: true, isSample: false }],
  });
  assert.equal(real.hasSampleMenu, false);
  assert.equal(real.menuEmpty, false);
  assert.equal(real.steps.find((s) => s.key === "menu").state, "done");
});

// --- Item 3: live proof from published owner demo menus ---

test("showcase slugs: owner-controlled allowlist with safe parsing", () => {
  assert.deepEqual(parseShowcaseSlugs(undefined), [...DEFAULT_SHOWCASE_SLUGS]);
  assert.deepEqual([...DEFAULT_SHOWCASE_SLUGS], ["nafas", "sura-table", "mndy-alwtnya", "saudi-shopping-world"]);
  assert.equal(SHOWCASE_DISPLAY_NAMES["saudi-shopping-world"].ar, "دار الضيافة");
  assert.equal(SHOWCASE_DISPLAY_NAMES["saudi-shopping-world"].en, "Dar Al Diyafa");
  assert.deepEqual(parseShowcaseSlugs("nafas, sura-table"), ["nafas", "sura-table"]);
  assert.deepEqual(parseShowcaseSlugs("BAD SLUG!, ../etc"), [...DEFAULT_SHOWCASE_SLUGS]);
  const server = read("src/lib/menu/live-showcase.ts");
  assert.match(server, /t\.is_published = true/);
  assert.match(server, /MENUUN_SHOWCASE_SLUGS/);
  const home = read("src/routes/index.tsx");
  assert.match(home, /id="live-menus"/);
  assert.match(home, /مساحاتنا التجريبية المنشورة/);
  assert.match(home, /href=\{menu\.href\}/);
  // Honest framing: no invented testimonials or client claims.
  assert.match(home, /لا صوراً ولا شهادات/);
});

// --- Item 4: two paths in the first screen + منيو QR subtitle ---

test("hero offers self-serve and managed paths and names منيو QR", () => {
  const home = read("src/routes/index.tsx");
  assert.match(home, /data-hero-paths/);
  assert.match(home, /ابنِه بنفسك/);
  assert.match(home, /نجهّزه عنك/);
  assert.match(home, /منصة منيو QR رقمي للمطاعم والكافيهات/);
  // Managed setup stays quote-only: no displayed price anywhere in hero.
  const heroStart = home.indexOf("data-hero-paths");
  const heroBlock = home.slice(heroStart, heroStart + 3000);
  assert.match(heroBlock, /اطلب عرضاً عبر واتساب/);
  assert.doesNotMatch(heroBlock, /ر\.س|ريال|SAR/);
});

// --- Item 5: phone deferred to onboarding without weakening verification ---

test("signup phone is optional; onboarding collects it with structural guards", () => {
  const contract = read("src/lib/auth/customer-registration-contract.ts");
  assert.match(contract, /phone: z\.union\(\[z\.literal\(""\), z\.string\(\)\.trim\(\)\.min\(8\)\.max\(30\)\]\)\.optional\(\)/);
  const login = read("src/routes/login.tsx");
  assert.match(login, /رقم الجوال السعودي \(اختياري الآن\)/);
  assert.doesNotMatch(login, /name="phone"[^>]*required/);
  assert.match(login, /phoneNumber: validationResult\.data\.phone \?\? undefined/);
  // Email verification flow is untouched.
  assert.match(login, /authClient\.sendVerificationEmail/);
  assert.match(login, /window\.location\.assign\("\/verify-email"/);
  const registration = read("src/lib/auth/customer-registration.ts");
  assert.match(registration, /if \(!data\.phone\?\.trim\(\)\) return \{ ok: true, data: \{ phone: null \} \}/);
  // Onboarding save: legacy leads and existing members cannot self-serve.
  assert.match(registration, /from tenant_members/);
  assert.match(registration, /from leads/);
  assert.doesNotMatch(registration, /NEW_REGISTRATION_SESSION_WINDOW_MS/);
  // Provisioning still requires a valid Saudi phone server-side.
  assert.match(read("src/lib/menu/self-serve-provisioning.ts"), /CUSTOMER_PHONE_REQUIRED/);
  const onboarding = read("src/routes/onboarding.tsx");
  assert.match(onboarding, /خطوة أخيرة قبل إنشاء مساحتك/);
});

// --- Item 6: security headers ---

test("security headers cover CSP/HSTS/frame/permissions and match vercel.json", () => {
  const byName = Object.fromEntries(SECURITY_HEADERS);
  assert.match(byName["content-security-policy"], /default-src 'self'/);
  assert.match(byName["content-security-policy"], /object-src 'none'/);
  assert.match(byName["content-security-policy"], /frame-ancestors 'self' https:\/\/grok\.com/);
  assert.match(byName["strict-transport-security"], /max-age=31536000; includeSubDomains/);
  assert.equal(byName["x-content-type-options"], "nosniff");
  assert.match(byName["permissions-policy"], /camera=\(\)/);
  assert.match(byName["permissions-policy"], /geolocation=\(\)/);
  const vercel = JSON.parse(read("vercel.json"));
  const edge = Object.fromEntries(vercel.headers[0].headers.map((h) => [h.key, h.value]));
  assert.deepEqual(edge, byName);
  assert.match(read("server/middleware/security-headers.ts"), /SECURITY_HEADERS/);
});

// --- Item 7: generic error message ---

test("error component never renders the raw error message", () => {
  const component = read("src/lib/error-component.tsx");
  assert.doesNotMatch(component, /error\.message/);
  assert.doesNotMatch(component, /\{message\}/);
  assert.match(component, /حدث خطأ غير متوقع/);
  assert.match(component, /console\.error\("AppErrorComponent", error\)/);
});
