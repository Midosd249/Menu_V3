import assert from "node:assert/strict";
import test from "node:test";
import { describeOffer, getOfferState, offerStateLabel } from "./offers.ts";
import type { ProductOffer } from "./types.ts";

const base: ProductOffer = {
  id: "o1", tenantId: "t1", productId: "p1", offerType: "percentage", value: 20,
  labelAr: "", labelEn: "", startsAt: null, endsAt: null, isActive: true,
};

test("offer summary prefers the owner's label and otherwise describes the deal", () => {
  assert.equal(describeOffer(base, "ar"), "خصم 20%");
  assert.equal(describeOffer(base, "en"), "20% off");
  assert.equal(describeOffer({ ...base, labelAr: "عرض نهاية الأسبوع" }, "ar"), "عرض نهاية الأسبوع");
  assert.equal(describeOffer({ ...base, offerType: "fixed", value: 5 }, "ar"), "خصم 5 ر.س");
  assert.equal(describeOffer({ ...base, offerType: "sale_price", value: 19 }, "en"), "Sale price 19 SAR");
  assert.equal(describeOffer({ ...base, offerType: "bogo", value: null }, "ar"), "اشترِ 1 واحصل على 1 مجاناً");
});

test("offer state distinguishes active, scheduled, ended and inactive", () => {
  const now = new Date("2026-12-23T12:00:00.000Z");
  assert.equal(getOfferState(base, now), "active");
  assert.equal(getOfferState({ ...base, startsAt: "2026-12-24T00:00:00.000Z" }, now), "scheduled");
  assert.equal(getOfferState({ ...base, endsAt: "2026-12-23T00:00:00.000Z" }, now), "ended");
  assert.equal(getOfferState({ ...base, isActive: false }, now), "inactive");
  assert.equal(offerStateLabel("active", "ar"), "عرض فعّال");
  assert.equal(offerStateLabel("scheduled", "en"), "Scheduled offer");
});
