import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  activationMessage,
  buildActivationMailtoUrl,
  buildActivationWhatsAppUrl,
  deriveActivationStage,
  isIncompleteStage,
} from "./activation-follow-up.ts";

test("stage derivation covers every funnel state and edge cases", () => {
  assert.equal(deriveActivationStage({ hasTenant: false, productCount: 0, isPublished: false }), "registered_no_workspace");
  // No tenant wins even if stale flags claim otherwise.
  assert.equal(deriveActivationStage({ hasTenant: false, productCount: 9, isPublished: true }), "registered_no_workspace");
  assert.equal(deriveActivationStage({ hasTenant: true, productCount: 0, isPublished: false }), "workspace_no_products");
  assert.equal(deriveActivationStage({ hasTenant: true, productCount: 1, isPublished: false }), "products_unpublished");
  assert.equal(deriveActivationStage({ hasTenant: true, productCount: 0, isPublished: true }), "published");
  assert.equal(deriveActivationStage({ hasTenant: true, productCount: 30, isPublished: true }), "published");
  assert.equal(isIncompleteStage("published"), false);
  assert.equal(isIncompleteStage("products_unpublished"), true);
});

test("whatsapp link normalizes Saudi numbers and encodes Arabic stage message", () => {
  const url = buildActivationWhatsAppUrl({ phone: "0551234567", stage: "workspace_no_products", ownerName: "أبو فهد", restaurantName: "مطعم النور" });
  assert.ok(url);
  assert.ok(url.startsWith("https://wa.me/966551234567?text="));
  const text = decodeURIComponent(url.split("?text=")[1]);
  assert.match(text, /أبو فهد/);
  assert.match(text, /مطعم النور/);
  assert.match(text, /تصوير منيوك/);
  // Already-international and bare-mobile forms normalize identically.
  assert.equal(
    buildActivationWhatsAppUrl({ phone: "+966 55 123 4567", stage: "published", ownerName: "", restaurantName: "x" })?.split("?")[0],
    "https://wa.me/966551234567",
  );
  assert.equal(buildActivationWhatsAppUrl({ phone: "", stage: "published", ownerName: "", restaurantName: "x" }), null);
  assert.equal(buildActivationWhatsAppUrl({ phone: "123", stage: "published", ownerName: "", restaurantName: "x" }), null);
});

test("mailto link carries encoded subject/body and rejects bad email", () => {
  const url = buildActivationMailtoUrl({ email: "owner@example.com", stage: "registered_no_workspace", ownerName: "", restaurantName: "" });
  assert.ok(url);
  assert.ok(url.startsWith("mailto:owner@example.com?subject="));
  const params = new URLSearchParams(url.split("?")[1]);
  assert.match(params.get("subject") ?? "", /أكمل إعداد منيو/);
  assert.match(params.get("body") ?? "", /لم تكمل إعداد مساحة/);
  assert.equal(buildActivationMailtoUrl({ email: "not-an-email", stage: "published", ownerName: "", restaurantName: "x" }), null);
  assert.equal(buildActivationMailtoUrl({ email: "", stage: "published", ownerName: "", restaurantName: "x" }), null);
});

test("each stage message is distinct and names the next step", () => {
  const stages = ["registered_no_workspace", "workspace_no_products", "products_unpublished", "published"] as const;
  const messages = stages.map((stage) => activationMessage({ stage, ownerName: "سارة", restaurantName: "كافيه سارة" }));
  assert.equal(new Set(messages).size, 4);
  assert.match(messages[2], /غير منشور/);
});

test("inbox query is platform-admin gated and includes tenant-less registrants", () => {
  const source = readFileSync(new URL("./platform.ts", import.meta.url), "utf8");
  const inbox = source.slice(source.indexOf("getPlatformActivationInbox"));
  assert.match(inbox, /assertPlatformAdmin\(context\.userId\)/);
  assert.match(inbox, /left join tenants t on t\.owner_user_id = u\."id"/);
  assert.match(inbox, /not exists \(select 1 from tenant_members/);
  assert.match(inbox, /is_platform_admin/);
  // Contact data must not be logged.
  assert.doesNotMatch(inbox, /console\.(log|info|warn)\([^)]*(phone|email)/i);
});
