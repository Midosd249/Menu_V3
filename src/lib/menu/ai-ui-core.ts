// Pure, deterministic helpers for the AI UI batches (ب+ج, 2026-12-29).
//
// Everything here is client-safe and model-free: the messy-order matcher,
// the "3 actions this week" rules, rating-reply draft templates, upsell
// cold-start seeding and tag merging. AI calls themselves go through the
// existing generateStructuredAi interface in ai-ui.ts; these helpers never
// invent numbers — every action carries the evidence it was derived from.

import { normalizeMenuSearch } from "./search-normalize.ts";

// ---------------------------------------------------------------- tags ---

export function mergeTags(existing: readonly string[], suggested: readonly string[], cap = 12): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const tag of [...existing, ...suggested]) {
    const clean = tag.trim().replace(/\s+/g, " ").slice(0, 40);
    if (!clean) continue;
    const key = normalizeMenuSearch(clean);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= cap) break;
  }
  return out;
}

export function parseTagsInput(value: string): string[] {
  return mergeTags([], value.split(/[،,;]+/));
}

// ------------------------------------------------------- messy order -----

export type MessyOrderProduct = { id: string; nameAr: string; nameEn: string; price: number; isAvailable: boolean };
export type MessyOrderLine = {
  raw: string;
  productId: string | null;
  productNameAr: string | null;
  quantity: number;
  unitPrice: number | null;
  lineTotal: number | null;
  matched: boolean;
  unavailable: boolean;
};
export type MessyOrderDraft = { lines: MessyOrderLine[]; total: number; unmatchedCount: number };

const QTY_WORDS: Record<string, number> = {
  واحد: 1, واحده: 1, حبه: 1, حبة: 1,
  اثنين: 2, اثنان: 2, تنين: 2, حبتين: 2,
  ثلاثه: 3, ثلاث: 3, تلاته: 3, تلات: 3,
  اربعه: 4, اربع: 4, خمسه: 5, خمس: 5,
  سته: 6, ست: 6, سبعه: 7, سبع: 7,
  ثمانيه: 8, ثمان: 8, تسعه: 9, تسع: 9, عشره: 10, عشر: 10,
};

function stripDefinite(token: string): string {
  return token.startsWith("ال") && token.length > 3 ? token.slice(2) : token;
}

function normalizedTokens(value: string): string[] {
  return normalizeMenuSearch(value)
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map(stripDefinite);
}

function extractQuantity(segment: string): { quantity: number; rest: string } {
  const normalized = normalizeMenuSearch(segment);
  // "2x", "x2", "×٢" (digits already Western after normalization)
  const times = normalized.match(/(?:^|\s)(\d{1,2})\s*[x×]\s*/i) ?? normalized.match(/(?:^|\s)[x×]\s*(\d{1,2})(?:\s|$)/i);
  if (times) {
    const quantity = Math.min(99, Math.max(1, Number(times[1])));
    return { quantity, rest: normalized.replace(times[0], " ") };
  }
  const tokens = normalized.split(/\s+/).filter(Boolean);
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i].replace(/[^\p{L}\p{N}]/gu, "");
    if (/^\d{1,2}$/.test(token)) {
      // A bare number is a quantity only at the segment edge, so prices or
      // sizes inside a name are not silently turned into quantities.
      if (i <= 1 || i === tokens.length - 1) {
        return { quantity: Math.min(99, Math.max(1, Number(token))), rest: tokens.filter((_, j) => j !== i).join(" ") };
      }
      continue;
    }
    const wordQty = QTY_WORDS[stripDefinite(token)] ?? QTY_WORDS[token];
    if (wordQty && (i === 0 || i === tokens.length - 1 || tokens[i - 1] === "عدد")) {
      return { quantity: wordQty, rest: tokens.filter((_, j) => j !== i).join(" ") };
    }
  }
  return { quantity: 1, rest: normalized };
}

const FILLER = new Set(["ابغى", "ابغي", "اريد", "عايز", "لو", "سمحت", "من", "فضلك", "طلب", "اطلب", "و", "مع", "عدد", "حبه", "حبة", "please", "i", "want", "order"]);

function matchProduct(segment: string, products: MessyOrderProduct[]): MessyOrderProduct | null {
  const segTokens = normalizedTokens(segment).filter((token) => !FILLER.has(token));
  if (!segTokens.length) return null;
  const segJoined = ` ${segTokens.join(" ")} `;
  let best: { product: MessyOrderProduct; score: number } | null = null;
  for (const product of products) {
    for (const name of [product.nameAr, product.nameEn]) {
      const nameTokens = normalizedTokens(name);
      if (!nameTokens.length) continue;
      const nameJoined = nameTokens.join(" ");
      let score = 0;
      if (segJoined.includes(` ${nameJoined} `)) score = 100 + nameTokens.length;
      else if (nameTokens.every((token) => segTokens.includes(token))) score = 80 + nameTokens.length;
      else if (nameTokens.length > 1 && nameTokens.filter((token) => segTokens.includes(token)).length >= nameTokens.length - 1 && segTokens.length <= nameTokens.length + 2) score = 50;
      if (score && (!best || score > best.score)) best = { product, score };
    }
  }
  return best?.product ?? null;
}

/**
 * Turn a rambling WhatsApp-style order text into a reviewable draft.
 * Matching is deterministic against the saved catalog; anything that does
 * not match is kept verbatim and flagged — never guessed, never dropped.
 */
export function parseMessyOrder(text: string, products: MessyOrderProduct[]): MessyOrderDraft {
  const segments = text
    .split(/[\n\r]+|[،,;؛]+|\s+\+\s+/)
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0)
    .slice(0, 40);
  const lines: MessyOrderLine[] = segments.map((raw) => {
    const { quantity, rest } = extractQuantity(raw);
    const product = matchProduct(rest, products);
    if (!product) {
      return { raw, productId: null, productNameAr: null, quantity, unitPrice: null, lineTotal: null, matched: false, unavailable: false };
    }
    return {
      raw,
      productId: product.id,
      productNameAr: product.nameAr,
      quantity,
      unitPrice: product.price,
      lineTotal: Math.round(product.price * quantity * 100) / 100,
      matched: true,
      unavailable: !product.isAvailable,
    };
  });
  // Merge duplicate matches of the same product into one line.
  const merged: MessyOrderLine[] = [];
  for (const line of lines) {
    const existing = line.productId ? merged.find((item) => item.productId === line.productId) : undefined;
    if (existing && existing.unitPrice != null) {
      existing.quantity += line.quantity;
      existing.lineTotal = Math.round(existing.unitPrice * existing.quantity * 100) / 100;
      existing.raw = `${existing.raw} + ${line.raw}`;
    } else merged.push({ ...line });
  }
  return {
    lines: merged,
    total: Math.round(merged.reduce((sum, line) => sum + (line.lineTotal ?? 0), 0) * 100) / 100,
    unmatchedCount: merged.filter((line) => !line.matched).length,
  };
}

// ---------------------------------------------------- weekly actions -----

export type WeeklyAction = {
  key: string;
  titleAr: string;
  titleEn: string;
  evidenceAr: string;
  evidenceEn: string;
  href: string;
};

type WeeklyProduct = {
  id: string; nameAr: string; nameEn: string; price: number;
  imageUrl: string; descriptionAr: string; allergens: string;
  isAvailable: boolean; isFeatured: boolean;
};

/**
 * "3 actions this week" from deterministic data the owner already has.
 * Rules only fire on observed facts; when nothing concrete exists the
 * list is empty and the UI says so instead of inventing advice.
 */
export function buildWeeklyActions(input: {
  products: WeeklyProduct[];
  topProducts?: Array<{ id?: string; nameAr?: string; nameEn?: string; count: number }>;
  visits?: number;
  whatsappClicks?: number;
  averageRating?: number | null;
  feedbackCount?: number;
}): WeeklyAction[] {
  const { products } = input;
  const actions: WeeklyAction[] = [];
  const available = products.filter((p) => p.isAvailable);

  const noAllergens = available.filter((p) => !p.allergens.trim());
  if (available.length >= 3 && noAllergens.length > 0) {
    actions.push({
      key: "allergens",
      titleAr: "أكمل معلومات الحساسية",
      titleEn: "Complete allergen information",
      evidenceAr: `${noAllergens.length} من ${available.length} صنفاً متاحاً بلا معلومات حساسية. اقتراحات الذكاء جاهزة للمراجعة والتأكيد منك — لا تُحفظ تلقائياً.`,
      evidenceEn: `${noAllergens.length} of ${available.length} available items have no allergen information. AI suggestions are ready for your review and confirmation — never saved automatically.`,
      href: "/studio/menu",
    });
  }

  const featured = products.filter((p) => p.isFeatured);
  const featuredUnavailable = featured.filter((p) => !p.isAvailable);
  if (featuredUnavailable.length > 0) {
    actions.push({
      key: "featured-unavailable",
      titleAr: "اختياراتنا فيها صنف نافد",
      titleEn: "A pick is sold out",
      evidenceAr: `${featuredUnavailable.map((p) => p.nameAr).join("، ")} في اختياراتنا لكنه غير متاح، فيختفي من أعلى المنيو. بدّله أو أعد إتاحته.`,
      evidenceEn: `${featuredUnavailable.map((p) => p.nameEn || p.nameAr).join(", ")} is in Our picks but unavailable, so it disappears from the top of the menu. Swap it or make it available.`,
      href: "/studio/menu",
    });
  } else if (available.length >= 6 && featured.length < 3) {
    actions.push({
      key: "featured-empty",
      titleAr: "فعّل «اختياراتنا»",
      titleEn: "Use Our picks",
      evidenceAr: `عندك ${available.length} صنفاً متاحاً و${featured.length} فقط في اختياراتنا (الحد 6). اختر ما تريد دفعه أولاً في أعلى المنيو.`,
      evidenceEn: `You have ${available.length} available items and only ${featured.length} in Our picks (limit 6). Choose what to push first at the top of the menu.`,
      href: "/studio/menu",
    });
  }

  const top = (input.topProducts ?? []).find((item) => item.count > 0);
  if (top) {
    const product = products.find((p) => (top.id && p.id === top.id) || p.nameAr === top.nameAr);
    if (product && product.isAvailable && !product.isFeatured && featured.length < 6) {
      actions.push({
        key: "top-not-featured",
        titleAr: `الأكثر مشاهدة ليس في اختياراتنا: ${product.nameAr}`,
        titleEn: `Most viewed is not in Our picks: ${product.nameEn || product.nameAr}`,
        evidenceAr: `شوهد ${top.count} مرة في الفترة الحالية وهو متاح، لكنه ليس ضمن اختياراتنا الظاهرة أعلى المنيو.`,
        evidenceEn: `Viewed ${top.count} times in the current period and available, but not in Our picks at the top of the menu.`,
        href: "/studio/menu",
      });
    } else if (product && !product.imageUrl.trim()) {
      actions.push({
        key: "top-no-image",
        titleAr: `الأكثر مشاهدة بلا صورة: ${product.nameAr}`,
        titleEn: `Most viewed has no photo: ${product.nameEn || product.nameAr}`,
        evidenceAr: `شوهد ${top.count} مرة في الفترة الحالية بلا صورة. صورة حقيقية للصنف نفسه أوضح للضيف من أي وصف.`,
        evidenceEn: `Viewed ${top.count} times in the current period with no photo. A real photo of the item itself beats any description.`,
        href: "/studio/menu",
      });
    }
  }

  const noImage = available.filter((p) => !p.imageUrl.trim());
  if (available.length >= 3 && noImage.length >= Math.ceil(available.length / 2)) {
    actions.push({
      key: "images",
      titleAr: "صور الأصناف ناقصة",
      titleEn: "Item photos are missing",
      evidenceAr: `${noImage.length} من ${available.length} صنفاً متاحاً بلا صورة. ابدأ بالأكثر طلباً عندك.`,
      evidenceEn: `${noImage.length} of ${available.length} available items have no photo. Start with your best sellers.`,
      href: "/studio/menu",
    });
  }

  const noDescription = available.filter((p) => !p.descriptionAr.trim());
  if (available.length >= 3 && noDescription.length >= Math.ceil(available.length / 2)) {
    actions.push({
      key: "descriptions",
      titleAr: "أوصاف عربية ناقصة",
      titleEn: "Arabic descriptions are missing",
      evidenceAr: `${noDescription.length} من ${available.length} صنفاً متاحاً بلا وصف عربي. مساعد الصنف يقترح وصفاً تراجعه قبل الحفظ.`,
      evidenceEn: `${noDescription.length} of ${available.length} available items have no Arabic description. The item assistant can draft one for your review before saving.`,
      href: "/studio/menu",
    });
  }

  if ((input.feedbackCount ?? 0) >= 3 && input.averageRating != null && input.averageRating < 4) {
    actions.push({
      key: "ratings",
      titleAr: "راجع تقييمات الضيوف",
      titleEn: "Review guest ratings",
      evidenceAr: `متوسط التقييم ${input.averageRating.toFixed(1)} من 5 عبر ${input.feedbackCount} تقييماً حقيقياً. مسودات الرد جاهزة في العملاء لتراجعها وترسلها بنفسك.`,
      evidenceEn: `Average rating is ${input.averageRating.toFixed(1)}/5 across ${input.feedbackCount} real ratings. Reply drafts are ready in Customers for you to review and send yourself.`,
      href: "/studio/guests",
    });
  }

  if ((input.visits ?? 0) >= 20 && (input.whatsappClicks ?? 0) === 0) {
    actions.push({
      key: "whatsapp",
      titleAr: "زيارات بلا تواصل واتساب",
      titleEn: "Visits but no WhatsApp contact",
      evidenceAr: `${input.visits} زيارة في الفترة الحالية وصفر نقرة واتساب مسجلة. تحقق أن رقم واتساب الفرع صحيح وظاهر.`,
      evidenceEn: `${input.visits} visits in the current period and zero recorded WhatsApp clicks. Check the branch WhatsApp number is correct and visible.`,
      href: "/studio/branches",
    });
  }

  return actions.slice(0, 3);
}

// -------------------------------------------------- rating reply draft ---

/**
 * Deterministic reply draft for a guest rating. Used as the honest
 * fallback when the AI draft is unavailable, and labelled as a draft the
 * owner edits and sends themselves — nothing is posted automatically and
 * no facts about the visit are invented.
 */
export function ratingReplyDraft(input: { rating: number | null; tenantNameAr: string; lang: "ar" | "en" }): string {
  const name = input.tenantNameAr.trim();
  if (input.lang === "en") {
    if (input.rating != null && input.rating >= 4) {
      return `Thank you for your kind rating${name ? ` and for choosing ${name}` : ""}. We are glad you enjoyed your visit and look forward to welcoming you again.`;
    }
    if (input.rating === 3) {
      return `Thank you for your honest feedback${name ? ` about ${name}` : ""}. We would love to do better on your next visit — please tell us what would have made it great.`;
    }
    return `We are sorry your experience${name ? ` at ${name}` : ""} fell short, and we appreciate you telling us. Please contact us directly so we can understand what happened and make it right.`;
  }
  if (input.rating != null && input.rating >= 4) {
    return `شكراً لتقييمك الكريم${name ? ` واختيارك ${name}` : ""}. سعداء أن تجربتك كانت طيبة، وننتظرك دائماً.`;
  }
  if (input.rating === 3) {
    return `شكراً لملاحظتك الصريحة${name ? ` عن ${name}` : ""}. نطمح أن تكون زيارتك القادمة أفضل — أخبرنا بما كان ينقص تجربتك.`;
  }
  return `نأسف أن تجربتك${name ? ` في ${name}` : ""} لم تكن بالمستوى، ونقدّر أنك أخبرتنا. تواصل معنا مباشرة لنفهم ما حدث ونصححه.`;
}

// ------------------------------------------------- upsell cold start -----

export type UpsellSeed = {
  sourceProductId: string;
  recommendedProductId: string;
  sourceNameAr: string;
  recommendedNameAr: string;
  reasonAr: string;
  reasonEn: string;
};

const DRINK_HINTS = ["مشروب", "مشروبات", "قهوة", "قهوه", "شاي", "عصير", "عصائر", "drink", "coffee", "tea", "juice", "beverage"];
const DESSERT_HINTS = ["حلا", "حلويات", "حلو", "كيك", "dessert", "sweet", "cake"];
const MAIN_HINTS = ["رئيسي", "أطباق", "اطباق", "وجبات", "برجر", "بيتزا", "ساندويتش", "main", "burger", "pizza", "sandwich", "grill", "مشويات"];

function categoryKind(nameAr: string, nameEn: string): "drink" | "dessert" | "main" | "other" {
  const haystack = normalizeMenuSearch(`${nameAr} ${nameEn}`);
  if (DRINK_HINTS.some((hint) => haystack.includes(normalizeMenuSearch(hint)))) return "drink";
  if (DESSERT_HINTS.some((hint) => haystack.includes(normalizeMenuSearch(hint)))) return "dessert";
  if (MAIN_HINTS.some((hint) => haystack.includes(normalizeMenuSearch(hint)))) return "main";
  return "other";
}

/**
 * Cold-start upsell pairs from category logic (main → drink/dessert),
 * clearly labelled as suggestions with no sales evidence yet. The owner
 * approves each pair explicitly; statistical candidates replace these
 * once real co-order data exists.
 */
export function buildUpsellSeeds(
  products: Array<{ id: string; nameAr: string; nameEn: string; categoryId: string | null; isAvailable: boolean; isFeatured: boolean }>,
  categories: Array<{ id: string; nameAr: string; nameEn: string }>,
  cap = 6,
): UpsellSeed[] {
  const kindByCategory = new Map(categories.map((c) => [c.id, categoryKind(c.nameAr, c.nameEn)]));
  const kindOf = (p: (typeof products)[number]) => (p.categoryId ? kindByCategory.get(p.categoryId) ?? "other" : "other");
  const available = products.filter((p) => p.isAvailable);
  const rank = (a: (typeof products)[number], b: (typeof products)[number]) => Number(b.isFeatured) - Number(a.isFeatured);
  const mains = available.filter((p) => kindOf(p) === "main").sort(rank);
  const drinks = available.filter((p) => kindOf(p) === "drink").sort(rank);
  const desserts = available.filter((p) => kindOf(p) === "dessert").sort(rank);
  const seeds: UpsellSeed[] = [];
  const used = new Set<string>();
  const push = (source: (typeof products)[number], target: (typeof products)[number] | undefined, reasonAr: string, reasonEn: string) => {
    if (!target || source.id === target.id) return;
    const key = [source.id, target.id].sort().join(":");
    if (used.has(key) || seeds.length >= cap) return;
    used.add(key);
    seeds.push({ sourceProductId: source.id, recommendedProductId: target.id, sourceNameAr: source.nameAr, recommendedNameAr: target.nameAr, reasonAr, reasonEn });
  };
  for (const main of mains) {
    push(main, drinks[0], "طبق رئيسي + مشروب: اقتراح بداية بلا دليل مبيعات بعد", "Main + drink: a starter suggestion with no sales evidence yet");
    push(main, desserts[0], "طبق رئيسي + حلا: اقتراح بداية بلا دليل مبيعات بعد", "Main + dessert: a starter suggestion with no sales evidence yet");
    if (seeds.length >= cap) break;
  }
  // Cafés often have no "main" category: coffee/drink → dessert is the
  // equivalent starter pair there.
  for (const drink of drinks) {
    push(drink, desserts[0], "مشروب + حلا: اقتراح بداية بلا دليل مبيعات بعد", "Drink + dessert: a starter suggestion with no sales evidence yet");
    if (seeds.length >= cap) break;
  }
  return seeds;
}
