import assert from "node:assert/strict";
import test from "node:test";
import { buildMenuSharePayload, shareOrCopy } from "./share.ts";

const payload = buildMenuSharePayload({
  restaurantName: "مطبخ نجد",
  branchName: "فرع العليا",
  url: "https://www.menuun.com/m/najd-kitchen/olaya",
  lang: "ar",
});

test("share payload carries the restaurant name and canonical menu URL", () => {
  assert.equal(payload.title, "منيو مطبخ نجد — فرع العليا");
  assert.match(payload.text, /مطبخ نجد/);
  assert.equal(payload.url, "https://www.menuun.com/m/najd-kitchen/olaya");
  const en = buildMenuSharePayload({ restaurantName: "Najd Kitchen", branchName: "Najd Kitchen", url: "https://x.test/m", lang: "en" });
  assert.equal(en.title, "Najd Kitchen menu");
});

test("shareOrCopy prefers the Web Share API", async () => {
  let shared: unknown = null;
  const outcome = await shareOrCopy(payload, { share: async (data) => { shared = data; } });
  assert.equal(outcome, "shared");
  assert.deepEqual(shared, payload);
});

test("shareOrCopy falls back to copying the link without navigator.share", async () => {
  let copied = "";
  const outcome = await shareOrCopy(payload, { clipboard: { writeText: async (text) => { copied = text; } } });
  assert.equal(outcome, "copied");
  assert.equal(copied, payload.url);
});

test("cancelling the native share sheet does not copy or error", async () => {
  let copied = false;
  const abort = new Error("cancelled");
  abort.name = "AbortError";
  const outcome = await shareOrCopy(payload, {
    share: async () => { throw abort; },
    clipboard: { writeText: async () => { copied = true; } },
  });
  assert.equal(outcome, "cancelled");
  assert.equal(copied, false);
});

test("shareOrCopy reports failure when neither path exists", async () => {
  assert.equal(await shareOrCopy(payload, {}), "failed");
  assert.equal(await shareOrCopy(payload, undefined), "failed");
});
