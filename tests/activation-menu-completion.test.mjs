import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { deriveMenuCompletion, SUGGESTED_AVAILABLE_ITEMS } from "../src/lib/menu/completion.ts";

const base = {
  tenant: { nameAr: "مطعم", logoUrl: "", coverUrl: "", isPublished: false },
  branches: [{ isActive: true }],
  categories: [],
  products: [],
};
const step = (c, key) => c.steps.find((s) => s.key === key);

test("empty menu: import is the next step even without a logo", () => {
  const c = deriveMenuCompletion(base);
  assert.equal(c.menuEmpty, true);
  assert.equal(c.nextStep.key, "menu");
  assert.equal(c.nextStep.href, "/studio/import");
  assert.equal(step(c, "preview").state, "locked");
  assert.equal(step(c, "publish").state, "locked");
  assert.equal(c.publishReady, false);
  assert.equal(c.isComplete, false);
});

test("products but none available: menu not ready, publish not ready", () => {
  const c = deriveMenuCompletion({ ...base, categories: [{ isActive: true }], products: [{ isAvailable: false }] });
  assert.equal(c.menuEmpty, false);
  assert.equal(step(c, "menu").state, "current");
  assert.equal(c.publishReady, false);
});

test("ready unpublished menu: preview is next, publish unlocked, identity does not gate", () => {
  const c = deriveMenuCompletion({ ...base, categories: [{ isActive: true }], products: [{ isAvailable: true }] });
  assert.equal(step(c, "menu").state, "done");
  assert.equal(c.nextStep.key, "preview");
  assert.equal(step(c, "publish").state, "current");
  assert.equal(c.publishReady, true);
  assert.equal(c.availableProductCount, 1);
  assert.equal(c.suggestedItems, SUGGESTED_AVAILABLE_ITEMS);
});

test("identity needs name plus logo or cover and an active branch", () => {
  const ready = { ...base, categories: [{ isActive: true }], products: [{ isAvailable: true }] };
  assert.equal(step(deriveMenuCompletion(ready), "identity").state, "current");
  const withLogo = { ...ready, tenant: { ...ready.tenant, logoUrl: "x" } };
  assert.equal(step(deriveMenuCompletion(withLogo), "identity").state, "done");
  const noBranch = { ...withLogo, branches: [{ isActive: false }] };
  assert.equal(step(deriveMenuCompletion(noBranch), "identity").state, "current");
});

test("published menu is complete and shrinks; share is the remaining action", () => {
  const c = deriveMenuCompletion({
    tenant: { nameAr: "مطعم", logoUrl: "x", coverUrl: "", isPublished: true },
    branches: [{ isActive: true }],
    categories: [{ isActive: true }],
    products: [{ isAvailable: true }],
  });
  assert.equal(c.isComplete, true);
  assert.equal(c.nextStep, null);
  assert.equal(step(c, "share").state, "current");
  assert.equal(c.progressPercent, 80);
});

test("source contract: checklist uses derivation, import-first, support link; publish guard untouched", () => {
  const component = readFileSync("src/components/studio-activation-checklist.tsx", "utf8");
  assert.match(component, /deriveMenuCompletion/);
  assert.match(component, /صوّر منيوك الحالي/);
  assert.match(component, /wa\.me/);
  const owner = readFileSync("src/lib/menu/owner.ts", "utf8");
  assert.match(owner, /categoryCount < 1 \|\| availableProductCount < 1/);
  const settings = readFileSync("src/routes/studio/settings.tsx", "utf8");
  assert.match(settings, /suggestedItems|SUGGESTED/);
});
