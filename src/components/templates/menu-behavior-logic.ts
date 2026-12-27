import { isOfferCurrentlyActive } from "../../lib/menu/offers.ts";
import type { BranchHour, Lang, ProductOffer, ProductOptions } from "../../lib/menu/types.ts";
import { weekdayLabel } from "../../lib/utils.ts";

/**
 * Unified guest-menu behavior shared by every theme renderer
 * (public-menu for Essential/Noir/Gallery, Signal Table, Taste/Heritage).
 * Theme identity stays in each template/CSS; behavior must not drift:
 * sold-out, offer badge text, open/closed wording, required-option
 * defaults, and preview-cart rules all come from here.
 */

export const menuText = (lang: Lang, ar: string, en: string) => (lang === "ar" ? ar || en : en || ar);

/** Short badge text that fits a small thumbnail; full wording stays in aria-labels. */
export const soldOutLabel = (lang: Lang) => menuText(lang, "نفد", "Sold out");
export const soldOutAriaLabel = (lang: Lang) => menuText(lang, "نفد / غير متاح حالياً", "Sold out / currently unavailable");

export const previewOrderNote = (lang: Lang) =>
  menuText(lang, "معاينة — لن يُرسل الطلب فعلياً", "Preview — the order will not actually be sent");

/**
 * The single discount signal shown on a card image. The owner's own label
 * wins; otherwise the badge states the offer's actual value (خصم 25%)
 * instead of a bare «عرض», matching what Studio shows the owner.
 */
export function offerBadgeText(offer: ProductOffer, lang: Lang): string {
  if (offer.offerType === "bogo") return menuText(lang, "الثاني مجاناً", "Second free");
  const label = menuText(lang, offer.labelAr, offer.labelEn).trim();
  if (label) return label;
  const value = offer.value == null ? null : Number(offer.value);
  if (value == null || !Number.isFinite(value)) return menuText(lang, "عرض", "Offer");
  switch (offer.offerType) {
    case "percentage":
      return menuText(lang, `خصم ${value}%`, `${value}% off`);
    case "fixed":
      return menuText(lang, `خصم ${value} ر.س`, `${value} SAR off`);
    case "sale_price":
      return menuText(lang, "سعر خاص", "Special price");
    default:
      return menuText(lang, "عرض", "Offer");
  }
}

/**
 * Marketing badge («جديد» / «الأكثر مبيعاً») sourced honestly from the
 * owner's own tags/dietary labels — there is no sales calculation and no
 * product created-at in the public payload, so nothing is inferred.
 * Returns the badge kind and the labels with the marketing words removed,
 * so the same word never renders twice (badge + plain tag text).
 */
export type MarketingBadgeKind = "new" | "best-seller";
const NEW_WORDS = new Set(["جديد", "new"]);
const BEST_SELLER_WORDS = new Set(["الأكثر مبيعاً", "الأكثر مبيعا", "best seller", "bestseller", "best-selling"]);
export function marketingBadge(labels: readonly string[]): { kind: MarketingBadgeKind | null; rest: string[] } {
  let kind: MarketingBadgeKind | null = null;
  const rest: string[] = [];
  for (const raw of labels) {
    const word = raw.trim().toLowerCase();
    if (NEW_WORDS.has(word)) { kind ??= "new"; continue; }
    if (BEST_SELLER_WORDS.has(word)) { kind = "best-seller"; continue; }
    if (raw.trim()) rest.push(raw);
  }
  return { kind, rest };
}
export const marketingBadgeLabel = (kind: MarketingBadgeKind, lang: Lang) =>
  kind === "new" ? menuText(lang, "جديد", "New") : menuText(lang, "الأكثر مبيعاً", "Best seller");

/**
 * Cart line pricing with BOGO applied. `unitPrice` already carries any
 * percentage/fixed/sale discount; for BOGO the free units are priced off
 * `bogoBaseUnitPrice` (variant or product base, add-ons still paid),
 * mirroring the server's calculateOffer so the cart, its total, and the
 * WhatsApp message show what the guest actually pays.
 */
export type CartPricingLine = { unitPrice: number; quantity: number; bogoBaseUnitPrice?: number };
export function cartLineSavings(line: CartPricingLine): number {
  if (!line.bogoBaseUnitPrice) return 0;
  return Math.floor(line.quantity / 2) * line.bogoBaseUnitPrice;
}
export function cartLineTotal(line: CartPricingLine): number {
  return Math.max(0, line.unitPrice * line.quantity - cartLineSavings(line));
}
export function cartTotal(lines: readonly CartPricingLine[]): number {
  return lines.reduce((sum, line) => sum + cartLineTotal(line), 0);
}
export function cartSavings(lines: readonly CartPricingLine[]): number {
  return lines.reduce((sum, line) => sum + cartLineSavings(line), 0);
}

export function activeOffer(offer: ProductOffer | undefined): ProductOffer | null {
  return offer && isOfferCurrentlyActive(offer) ? offer : null;
}

const toMinutes = (value: string | null): number | null => {
  if (!value) return null;
  const [hours, minutes] = value.split(":").map(Number);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  return hours * 60 + minutes;
};

function formatOpeningTime(minutes: number, lang: Lang): string {
  const date = new Date();
  date.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return new Intl.DateTimeFormat(lang === "ar" ? "ar-SA" : "en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export type OpenStatus = { open: boolean; label: string };

/**
 * "Open now" or "Closed — opens <when>" derived from branch hours.
 * Returns null when no hours are configured at all (show nothing).
 * Handles overnight closing (closesAt <= opensAt) including the
 * early-morning tail of yesterday's session.
 */
export function openStatus(hours: BranchHour[], lang: Lang, now: Date = new Date()): OpenStatus | null {
  if (!hours.length) return null;
  const today = now.getDay();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const rowFor = (weekday: number) => hours.find((hour) => hour.weekday === weekday);

  const isOpenAt = (weekday: number, minutes: number, fromPreviousDay: boolean): boolean => {
    const row = rowFor(weekday);
    if (!row || row.isClosed) return false;
    const opens = toMinutes(row.opensAt);
    const closes = toMinutes(row.closesAt);
    if (opens == null || closes == null) return false;
    if (closes > opens) return !fromPreviousDay && minutes >= opens && minutes < closes;
    // Overnight: session runs opens -> next-day closes.
    return fromPreviousDay ? minutes < closes : minutes >= opens;
  };

  if (isOpenAt(today, nowMinutes, false) || isOpenAt((today + 6) % 7, nowMinutes, true)) {
    return { open: true, label: menuText(lang, "مفتوح الآن", "Open now") };
  }

  for (let offset = 0; offset <= 7; offset += 1) {
    const weekday = (today + offset) % 7;
    const row = rowFor(weekday);
    if (!row || row.isClosed) continue;
    const opens = toMinutes(row.opensAt);
    if (opens == null) continue;
    if (offset === 0 && opens <= nowMinutes) continue;
    const time = formatOpeningTime(opens, lang);
    const day =
      offset === 0
        ? ""
        : offset === 1
          ? menuText(lang, "غداً ", "tomorrow ")
          : `${weekdayLabel(weekday, lang)} `;
    return {
      open: false,
      label: menuText(lang, `مغلق — يفتح ${day}${time}`, `Closed — opens ${day}${time}`),
    };
  }

  return { open: false, label: menuText(lang, "مغلق", "Closed") };
}

/**
 * Preselect the cheapest available options that satisfy each required
 * modifier group, so the add button is usable immediately instead of
 * silently waiting on an unchosen required group. Optional groups and
 * variants keep their existing defaults.
 */
export function defaultRequiredSelections(options?: ProductOptions): string[] {
  if (!options) return [];
  const selected: string[] = [];
  for (const group of options.groups) {
    if (!group.isActive) continue;
    const needed = Math.min(Math.max(group.minSelect, group.isRequired ? 1 : 0), group.maxSelect);
    if (needed <= 0) continue;
    const available = options.options
      .filter((option) => option.groupId === group.id && option.isAvailable)
      .sort((a, b) => a.priceDelta - b.priceDelta);
    selected.push(...available.slice(0, needed).map((option) => option.id));
  }
  return selected;
}

/** Variant + modifier labels for a cart line, in display order. */
export function cartOptionLabels(
  options: ProductOptions,
  variantId: string,
  modifierOptionIds: string[],
  lang: Lang,
): string[] {
  const variant = options.variants.find((entry) => entry.id === variantId);
  const modifiers = options.options.filter((option) => modifierOptionIds.includes(option.id));
  return [variant, ...modifiers]
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
    .map((entry) => menuText(lang, entry.nameAr, entry.nameEn));
}
