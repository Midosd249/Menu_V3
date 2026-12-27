import assert from "node:assert/strict";
import test from "node:test";
import {
  cartLineTotal,
  cartOptionLabels,
  cartSavings,
  cartTotal,
  marketingBadge,
  defaultRequiredSelections,
  offerBadgeText,
  openStatus,
} from "./menu-behavior-logic.ts";
import type { BranchHour, ProductOffer, ProductOptions } from "../../lib/menu/types.ts";

// 2026-12-25 is a Friday (weekday 5).
const friday = (hour: number, minute = 0) => new Date(2026, 11, 25, hour, minute);
const hour = (weekday: number, opensAt: string | null, closesAt: string | null, isClosed = false): BranchHour => ({
  branchId: "b1",
  weekday,
  opensAt,
  closesAt,
  isClosed,
});

test("openStatus: open now, closed with today's opening, closed until tomorrow", () => {
  const hours = [hour(5, "07:00", "23:00"), hour(6, "09:00", "23:00")];
  assert.deepEqual(openStatus(hours, "en", friday(12)), { open: true, label: "Open now" });
  assert.match(openStatus(hours, "en", friday(5))!.label, /^Closed — opens 7:00 AM$/);
  assert.match(openStatus(hours, "ar", friday(5))!.label, /^مغلق — يفتح /);
  assert.match(openStatus(hours, "en", friday(23, 30))!.label, /^Closed — opens tomorrow 9:00 AM$/);
});

test("openStatus: closed day, overnight tail, no hours", () => {
  const closedFriday = [hour(5, null, null, true), hour(6, "09:00", "23:00")];
  assert.match(openStatus(closedFriday, "en", friday(12))!.label, /^Closed — opens tomorrow/);
  const overnight = [hour(4, "18:00", "02:00"), hour(5, "18:00", "02:00")];
  assert.equal(openStatus(overnight, "en", friday(1))!.open, true);
  assert.equal(openStatus(overnight, "en", friday(12))!.open, false);
  assert.equal(openStatus([], "en", friday(12)), null);
});

test("defaultRequiredSelections picks cheapest available to satisfy required groups only", () => {
  const options: ProductOptions = {
    variants: [],
    groups: [
      { id: "g1", tenantId: "t", nameAr: "التقديم", nameEn: "Serving", minSelect: 1, maxSelect: 1, sortOrder: 0, isRequired: true, isActive: true },
      { id: "g2", tenantId: "t", nameAr: "إضافات", nameEn: "Extras", minSelect: 0, maxSelect: 2, sortOrder: 1, isRequired: false, isActive: true },
      { id: "g3", tenantId: "t", nameAr: "قديم", nameEn: "Old", minSelect: 1, maxSelect: 1, sortOrder: 2, isRequired: true, isActive: false },
    ],
    options: [
      { id: "o-paid", tenantId: "t", groupId: "g1", nameAr: "علبة", nameEn: "Box", priceDelta: 36, sortOrder: 0, isAvailable: true },
      { id: "o-free", tenantId: "t", groupId: "g1", nameAr: "دافئ", nameEn: "Warm", priceDelta: 0, sortOrder: 1, isAvailable: true },
      { id: "o-extra", tenantId: "t", groupId: "g2", nameAr: "جبن", nameEn: "Cheese", priceDelta: 5, sortOrder: 0, isAvailable: true },
      { id: "o-old", tenantId: "t", groupId: "g3", nameAr: "x", nameEn: "x", priceDelta: 0, sortOrder: 0, isAvailable: true },
    ],
  };
  assert.deepEqual(defaultRequiredSelections(options), ["o-free"]);
  assert.deepEqual(defaultRequiredSelections(undefined), []);
});

test("offerBadgeText: one honest label; cartOptionLabels lists variant then modifiers", () => {
  const bogo: ProductOffer = {
    id: "of1", tenantId: "t", productId: "p", offerType: "bogo", value: null,
    labelAr: "خصم", labelEn: "Sale", startsAt: null, endsAt: null, isActive: true,
  };
  assert.equal(offerBadgeText(bogo, "ar"), "الثاني مجاناً");
  assert.equal(offerBadgeText({ ...bogo, offerType: "percentage", value: 25 }, "ar"), "خصم");
  const options: ProductOptions = {
    variants: [{ id: "v1", tenantId: "t", productId: "p", nameAr: "علبة 4 حبات", nameEn: "Box of 4", price: 50, sortOrder: 0, isAvailable: true }],
    groups: [],
    options: [{ id: "o1", tenantId: "t", groupId: "g", nameAr: "دافئ", nameEn: "Warm", priceDelta: 0, sortOrder: 0, isAvailable: true }],
  };
  assert.deepEqual(cartOptionLabels(options, "v1", ["o1"], "ar"), ["علبة 4 حبات", "دافئ"]);
});

test("offerBadgeText states the value when the owner left no label", () => {
  const base: ProductOffer = {
    id: "of2", tenantId: "t", productId: "p", offerType: "percentage", value: 25,
    labelAr: "", labelEn: "", startsAt: null, endsAt: null, isActive: true,
  };
  assert.equal(offerBadgeText(base, "ar"), "خصم 25%");
  assert.equal(offerBadgeText(base, "en"), "25% off");
  assert.equal(offerBadgeText({ ...base, offerType: "fixed", value: 10 }, "ar"), "خصم 10 ر.س");
  assert.equal(offerBadgeText({ ...base, offerType: "sale_price", value: 35 }, "ar"), "سعر خاص");
  assert.equal(offerBadgeText({ ...base, labelAr: "عرض الأسبوع" }, "ar"), "عرض الأسبوع");
});

test("BOGO cart pricing: second free in line, total, and savings", () => {
  const line = { unitPrice: 30, quantity: 2, bogoBaseUnitPrice: 30 };
  assert.equal(cartLineTotal(line), 30);
  assert.equal(cartLineTotal({ ...line, quantity: 3 }), 60);
  assert.equal(cartLineTotal({ ...line, quantity: 1 }), 30);
  // Add-ons stay paid: unit 34 = base 30 + 4 add-on, free unit saves base only.
  assert.equal(cartLineTotal({ unitPrice: 34, quantity: 2, bogoBaseUnitPrice: 30 }), 38);
  assert.equal(cartTotal([line, { unitPrice: 18, quantity: 1 }]), 48);
  assert.equal(cartSavings([line]), 30);
});

test("marketingBadge comes from owner labels only, without duplication", () => {
  assert.deepEqual(marketingBadge(["جديد", "حار"]), { kind: "new", rest: ["حار"] });
  assert.deepEqual(marketingBadge(["الأكثر مبيعاً", "نباتي"]), { kind: "best-seller", rest: ["نباتي"] });
  assert.deepEqual(marketingBadge(["حار"]), { kind: null, rest: ["حار"] });
});
