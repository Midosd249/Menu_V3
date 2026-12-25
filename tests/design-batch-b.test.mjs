import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  clearSignupIntent,
  mergeSignupIntent,
  normalizePlanCode,
  parseSignupIntent,
  planDisplayName,
  readSignupIntent,
  saveSignupIntent,
} from "../src/lib/menu/signup-intent.ts";

// Design Batch B (2026-12-22 audit): trust + marketing conversion.
// No fabricated social proof: the trust section states only operational
// guarantees that are true in code (14-day trial, no automatic charge,
// WhatsApp support, five themes/two languages, 48h managed setup).

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, value),
    removeItem: (key) => map.delete(key),
  };
}

test("signup intent parses valid theme/plan and drops invalid values", () => {
  assert.deepEqual(parseSignupIntent("?mode=signup&theme=noir&plan=starter"), { theme: "noir", plan: "starter" });
  assert.deepEqual(parseSignupIntent("?theme=HERITAGE&plan=PRO"), { theme: "heritage", plan: "pro" });
  assert.deepEqual(parseSignupIntent("?theme=evil&plan=enterprise"), { theme: null, plan: null });
  assert.deepEqual(parseSignupIntent(""), { theme: null, plan: null });
  assert.equal(normalizePlanCode(" free "), "free");
  assert.equal(normalizePlanCode(42), null);
  assert.equal(planDisplayName("starter", "ar"), "نمو");
});

test("signup intent survives storage round-trip and clears after onboarding", () => {
  const storage = memoryStorage();
  saveSignupIntent(storage, { theme: "gallery", plan: "pro" });
  assert.deepEqual(readSignupIntent(storage), { theme: "gallery", plan: "pro" });
  // A later visit with only a plan must not erase the stored theme.
  saveSignupIntent(storage, { theme: null, plan: "free" });
  assert.deepEqual(readSignupIntent(storage), { theme: "gallery", plan: "free" });
  clearSignupIntent(storage);
  assert.deepEqual(readSignupIntent(storage), { theme: null, plan: null });
  assert.deepEqual(
    mergeSignupIntent({ theme: null, plan: "starter" }, { theme: "noir", plan: "pro" }),
    { theme: "noir", plan: "starter" },
  );
});

test("pricing and home plan CTAs carry plan intent into signup", async () => {
  const pricing = await readFile("src/routes/pricing.tsx", "utf8");
  assert.match(pricing, /search=\{\{ mode: "signup", plan: plan\.code \} as never\}/);
  assert.match(pricing, /aria-pressed=\{billingInterval === "monthly"\}/);
  const home = await readFile("src/routes/index.tsx", "utf8");
  assert.match(home, /search=\{\{ mode: "signup", plan: plan\.code \} as never\}/);
});

test("login preserves intent, acknowledges it, and drops confirm-password friction", async () => {
  const login = await readFile("src/routes/login.tsx", "utf8");
  assert.match(login, /parseSignupIntent\(window\.location\.search\)/);
  assert.match(login, /saveSignupIntent\(window\.localStorage, merged\)/);
  assert.match(login, /planDisplayName\(intent\.plan, lang\)/);
  assert.doesNotMatch(login, /name="confirmPassword"/);
  assert.match(login, /confirmPassword: password/);
  assert.match(login, /showPassword \? "text" : "password"/);
  assert.match(login, /fieldError\?\.field === "phone"/);
  // Google is offered for signup too, not only sign-in.
  assert.doesNotMatch(login, /\{!signup && <><div className="grid gap-2">\{GROK_PROVIDERS/);
});

test("onboarding preselects the stored theme, shows progress, and clears intent", async () => {
  const onboarding = await readFile("src/routes/onboarding.tsx", "utf8");
  assert.match(onboarding, /readStoredSignupIntent\(\)/);
  assert.match(onboarding, /if \(stored\.theme\) setThemeKey\(stored\.theme\)/);
  assert.match(onboarding, /MENU_THEMES\.map/);
  assert.match(onboarding, /aria-current=\{index === 1 \? "step" : undefined\}/);
  assert.match(onboarding, /clearStoredSignupIntent\(\)/);
  assert.match(onboarding, /whatsappConsent: form\.get\("whatsappConsent"\) === "on", themeKey/);
  // WhatsApp consent stays optional and unchecked by default.
  assert.doesNotMatch(onboarding, /name="whatsappConsent"[^>]*checked/);
});

test("provisioning validates and applies the theme server-side, best-effort", async () => {
  const provisioning = await readFile("src/lib/menu/self-serve-provisioning.ts", "utf8");
  assert.match(provisioning, /themeKey: z\.enum\(\["essential", "editorial", "noir", "heritage", "gallery"\]\)\.optional\(\)/);
  assert.match(provisioning, /update tenants\s+set theme_key = \$\{data\.themeKey\}/);
  assert.match(provisioning, /where id = \$\{result\[0\]\.tenant_id\}/);
});

test("original logo is used on marketing and auth surfaces, not text wordmarks", async () => {
  for (const file of [
    "src/routes/index.tsx",
    "src/routes/pricing.tsx",
    "src/routes/login.tsx",
    "src/routes/onboarding.tsx",
    "src/routes/forgot-password.tsx",
    "src/routes/reset-password.tsx",
    "src/routes/verify-email.tsx",
    "src/routes/terms.tsx",
    "src/routes/privacy.tsx",
    "src/routes/themes/index.tsx",
  ]) {
    const source = await readFile(file, "utf8");
    assert.match(source, /<MenuunLogo lang=\{lang\}|<MarketingHeader/, file);
    assert.doesNotMatch(source, /font-display text-xl font-semibold">Menuun</, file);
  }
  // The crammed marketing footer is gone from narrow auth columns, except
  // login, whose brand browser contract requires the full marketing footer.
  for (const file of ["src/routes/forgot-password.tsx", "src/routes/reset-password.tsx", "src/routes/verify-email.tsx"]) {
    const source = await readFile(file, "utf8");
    assert.doesNotMatch(source, /<MarketingFooter \/>/, file);
  }
  const login = await readFile("src/routes/login.tsx", "utf8");
  assert.match(login, /<MarketingFooter \/>/);
  assert.equal((login.match(/data-auth-link/g) ?? []).length, 3);
});

test("home trust section is honest: guarantees only, no invented proof", async () => {
  const home = await readFile("src/routes/index.tsx", "utf8");
  assert.match(home, /id="trust"/);
  assert.match(home, /لا نعرض شهادات أو أرقاماً لا نستطيع إثباتها/);
  assert.match(home, /14 يوماً بكل المزايا/);
  assert.match(home, /لا تحصيل تلقائي/);
  assert.match(home, /MANAGED_SETUP_TURNAROUND_HOURS/);
  assert.doesNotMatch(home, /تصاميم محمية|protected themes/);
  assert.doesNotMatch(home, /اختبار الجودة|first-class quality case/);
});

test("managed-setup scope is explicit and quote-only pricing is unchanged", async () => {
  const pricing = await readFile("src/routes/pricing.tsx", "utf8");
  assert.match(pricing, /ما نجهّزه لك/);
  assert.match(pricing, /ما نحتاجه منك/);
  assert.match(pricing, /اطلب عرضاً عبر واتساب/);
  assert.match(pricing, /id="managed-setup"/);
  const managed = await readFile("src/lib/menu/managed-setup.ts", "utf8");
  assert.match(managed, /MANAGED_SETUP_TURNAROUND_HOURS = 48/);
});

test("themes page hides technical keys and carries theme intent to signup", async () => {
  const themes = await readFile("src/routes/themes/index.tsx", "utf8");
  assert.doesNotMatch(themes, /\{theme\.key\}<\/span>/);
  assert.match(themes, /search=\{\{ mode: "signup", theme: theme\.key \} as never\}/);
  assert.match(themes, /<MarketingFooter \/>/);
});

test("only one social provider exists, so no duplicate X button can render", async () => {
  const providers = await readFile("src/lib/auth/providers.ts", "utf8");
  assert.equal((providers.match(/providerId:/g) ?? []).length, 2); // type field + single entry
  assert.match(providers, /providerId: "grok-google"/);
});
