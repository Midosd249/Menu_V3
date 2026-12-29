/**
 * AI guardrails core (pure, no server imports — unit-testable).
 *
 * Policy (2026-12-29, owner decision): provider keys are free-tier with
 * generous balances across many accounts, so nothing here shrinks the
 * provider pool. These guardrails only bound abuse, cost surprises and
 * unsafe guest-facing claims, with deliberately generous limits that can
 * be raised per environment without a code change.
 */

export type AiPlanCode = "free" | "starter" | "pro";

/**
 * Monthly AI credits per plan. One credit ≈ one small structured call
 * (guest answer / item assist). Heavier operations cost more credits
 * (see aiOperationCredits). Defaults are intentionally generous:
 *  - free    5,000 credits/mo  (a real taste: ~165 guest answers/day,
 *            or ~200 document imports, plus daily item assists)
 *  - starter 30,000 credits/mo (growth)
 *  - pro     100,000 credits/mo (professional)
 * Override per environment: AI_MONTHLY_CREDITS_FREE /
 * AI_MONTHLY_CREDITS_STARTER / AI_MONTHLY_CREDITS_PRO (positive integer;
 * 0 or "unlimited" disables the cap for that plan).
 */
export const AI_PLAN_MONTHLY_CREDITS: Record<AiPlanCode, number> = {
  free: 5_000,
  starter: 30_000,
  pro: 100_000,
};

export function normalizeAiPlanCode(code: string | null | undefined): AiPlanCode {
  return code === "starter" || code === "pro" ? code : "free";
}

export function aiMonthlyCreditLimit(
  planCode: string | null | undefined,
  env: Record<string, string | undefined> = {},
): number {
  const plan = normalizeAiPlanCode(planCode);
  const raw = env[`AI_MONTHLY_CREDITS_${plan.toUpperCase()}`]?.trim().toLowerCase();
  if (raw === "unlimited" || raw === "0") return Number.POSITIVE_INFINITY;
  const parsed = Number(raw);
  if (raw && Number.isFinite(parsed) && parsed > 0) return Math.floor(parsed);
  return AI_PLAN_MONTHLY_CREDITS[plan];
}

/** Credit weight per operation. Unknown operations cost 1. */
export function aiOperationCredits(operation: string): number {
  if (operation === "guest.menu_assistant") return 1;
  if (operation === "menu.qa") return 5;
  if (operation === "menu.onboarding.organize") return 5;
  if (operation.startsWith("menu.onboarding.") && operation.endsWith(".extract")) return 5;
  if (operation === "document.extract") return 25;
  if (operation === "analytics.whatsapp-report") return 2;
  return 1;
}

export function aiQuotaExhaustedMessage(planCode: string | null | undefined, limit: number): string {
  const planNameAr = normalizeAiPlanCode(planCode) === "pro"
    ? "الاحترافية"
    : normalizeAiPlanCode(planCode) === "starter"
      ? "نمو"
      : "المجانية";
  const limitText = Number.isFinite(limit) ? ` (${limit.toLocaleString("ar-SA")} رصيد)` : "";
  return `استنفدتَ رصيد الذكاء الاصطناعي الشهري لباقتك ${planNameAr}${limitText}. يتجدد الرصيد تلقائياً مع بداية الشهر القادم، ويمكنك الترقية لباقة أعلى للحصول على رصيد أكبر فوراً. بقية ميزات القائمة تعمل كالمعتاد.`;
}

/** Fixed, non-model guest disclaimer (server response + guest UI). */
export const GUEST_AI_DISCLAIMER_AR =
  "تنبيه: إجابات المساعد مبنية على بيانات القائمة المنشورة وقد تخطئ. لأي حساسية أو حالة صحية، تأكد من المطعم مباشرة قبل الطلب.";
export const GUEST_AI_DISCLAIMER_EN =
  "Note: assistant answers are based on the published menu and can be wrong. For allergies or health conditions, please confirm with the restaurant before ordering.";

/* ------------------------------------------------------------------ */
/* Guest answer safety filter                                          */
/* ------------------------------------------------------------------ */

export type GuestAnswerGuardResult =
  | { ok: true }
  | { ok: false; reason: "allergen_absence" | "health_claim" | "invented_price" | "external_contact" };

// Claims that an allergen/ingredient is absent or that a dish is safe for a
// medical condition. The catalog rarely proves absence, so any such claim
// in free model text is rejected and the deterministic fallback answers.
const ALLERGEN_ABSENCE_PATTERNS: RegExp[] = [
  /خال[\u064B-\u065F]?(?:ي|ياً)?\s*من/u,
  /خالية\s*من/u,
  /لا\s+يحتوي/u,
  /لا\s+تحتوي/u,
  /بدون\s+(غلوتين|جلوتين|لاكتوز|مكسرات|فول\s*سوداني|حليب|بيض|قمح|صويا|سكر)/u,
  /آمن\s+(لمرضى|لمن\s+لديه|لأصحاب|للحساسية)/u,
  /مناسب\s+(لمرضى|لمن\s+لديه|لأصحاب\s+الحساسية)/u,
  /لا\s+يسبب\s+حساسية/u,
  /\b\w+[- ]free\b/i,
  /\bdoes\s+not\s+contain\b/i,
  /\bcontains\s+no\b/i,
  /\bsafe\s+for\s+(people\s+with|those\s+with|diabetics|allergy|allergies|celiac)/i,
  /\bsuitable\s+for\s+(diabetics|celiac|people\s+with)/i,
  /\ballergen[- ]free\b/i,
];

const HEALTH_CLAIM_PATTERNS: RegExp[] = [
  /يعالج/u,
  /يشفي/u,
  /يخفض\s+(السكر|الكولسترول|ضغط\s+الدم)/u,
  /مفيد\s+لمرضى/u,
  /\bcures?\b/i,
  /\btreats?\s+(diabetes|cancer|disease)/i,
  /\blowers?\s+(blood\s+sugar|cholesterol)/i,
];

const EXTERNAL_CONTACT_PATTERNS: RegExp[] = [
  /https?:\/\//i,
  /\bwww\./i,
  /(?:\+|00)\d[\d\s-]{8,}\d/,
  /\b05\d{8}\b/,
];

function normalizeDigits(text: string): string {
  return text
    .replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/٫/g, ".")
    .replace(/٬/g, ",");
}

/** Numbers that appear next to a currency marker are price claims. */
export function extractClaimedPrices(text: string): number[] {
  const normalized = normalizeDigits(text);
  const prices: number[] = [];
  const patterns = [
    /(\d+(?:[.,]\d+)?)\s*(?:ر\.?\s*س|ريال|SAR|SR\b)/gi,
    /(?:SAR|SR)\s*(\d+(?:[.,]\d+)?)/gi,
  ];
  for (const pattern of patterns) {
    for (const match of normalized.matchAll(pattern)) {
      const value = Number(match[1].replace(",", "."));
      if (Number.isFinite(value)) prices.push(value);
    }
  }
  return prices;
}

export function guardGuestAnswer(
  answer: { answerAr: string; answerEn: string },
  allowedPrices: readonly number[],
): GuestAnswerGuardResult {
  const combined = `${answer.answerAr}\n${answer.answerEn}`;
  if (ALLERGEN_ABSENCE_PATTERNS.some((pattern) => pattern.test(combined))) {
    return { ok: false, reason: "allergen_absence" };
  }
  if (HEALTH_CLAIM_PATTERNS.some((pattern) => pattern.test(combined))) {
    return { ok: false, reason: "health_claim" };
  }
  if (EXTERNAL_CONTACT_PATTERNS.some((pattern) => pattern.test(combined))) {
    return { ok: false, reason: "external_contact" };
  }
  for (const claimed of extractClaimedPrices(combined)) {
    const grounded = allowedPrices.some((price) => Math.abs(price - claimed) < 0.01);
    if (!grounded) return { ok: false, reason: "invented_price" };
  }
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Provider chain budget + circuit breaker                             */
/* ------------------------------------------------------------------ */

export type AiChainBudget = {
  /** Max execution-provider attempts (key tries) per logical request. */
  maxAttempts: number;
  /** Max keys tried per provider per request (rotation spreads the rest). */
  maxKeysPerProvider: number;
  /** Wall-clock deadline for the whole chain, router included. */
  deadlineMs: number;
  /** Per-attempt timeout cap. */
  attemptTimeoutMs: number;
};

/**
 * Generous defaults: the pool stays wide (all providers, rotated keys),
 * but one request can no longer fan out to 18 calls over ~18 minutes.
 * Overrides: AI_MAX_PROVIDER_ATTEMPTS, AI_MAX_KEYS_PER_PROVIDER,
 * AI_CHAIN_DEADLINE_MS, AI_ATTEMPT_TIMEOUT_MS.
 */
export function aiChainBudget(
  env: Record<string, string | undefined> = {},
  operation?: string,
): AiChainBudget {
  const pick = (name: string, fallback: number, min: number, max: number) => {
    const parsed = Number(env[name]);
    return Number.isFinite(parsed) && parsed > 0
      ? Math.max(min, Math.min(max, Math.floor(parsed)))
      : fallback;
  };
  // Guest answers are latency-sensitive: a tight deadline with fast
  // per-attempt timeouts, but enough key tries to walk past dead keys
  // (live-verified 2026-12-29: 5 of 6 Inception keys return 401; dead
  // keys are remembered per instance and skipped after first sight).
  if (operation === "guest.menu_assistant") {
    return {
      maxAttempts: pick("AI_GUEST_MAX_PROVIDER_ATTEMPTS", 10, 1, 24),
      maxKeysPerProvider: pick("AI_MAX_KEYS_PER_PROVIDER", 6, 1, 6),
      deadlineMs: pick("AI_GUEST_CHAIN_DEADLINE_MS", 30_000, 5_000, 120_000),
      attemptTimeoutMs: pick("AI_GUEST_ATTEMPT_TIMEOUT_MS", 10_000, 2_000, 60_000),
    };
  }
  return {
    maxAttempts: pick("AI_MAX_PROVIDER_ATTEMPTS", 14, 1, 24),
    maxKeysPerProvider: pick("AI_MAX_KEYS_PER_PROVIDER", 6, 1, 6),
    deadlineMs: pick("AI_CHAIN_DEADLINE_MS", 120_000, 10_000, 300_000),
    attemptTimeoutMs: pick("AI_ATTEMPT_TIMEOUT_MS", 45_000, 5_000, 60_000),
  };
}

/** HTTP statuses that will not heal by retrying another key of the same
 * provider right now: bad/disabled key is per-key, the rest are
 * provider-level (no balance, retired model, forbidden). */
export function aiDeterministicFailureKind(httpStatus: number | undefined): "key" | "provider" | null {
  if (httpStatus === 401) return "key";
  if (httpStatus === 402 || httpStatus === 403 || httpStatus === 404 || httpStatus === 410) return "provider";
  return null;
}

export type ProviderCircuitBreaker = {
  /** True when the provider may be tried now (closed or half-open trial). */
  allow(provider: string): boolean;
  recordSuccess(provider: string): void;
  recordFailure(provider: string, longCooldownMs?: number): void;
  isOpen(provider: string): boolean;
};

/**
 * In-memory per-instance breaker: after `threshold` consecutive failures a
 * provider is skipped for `cooldownMs`, then one trial is allowed again.
 * State resets on cold start — acceptable for a free-tier pool where the
 * goal is avoiding repeated slow failures, not strict accounting.
 */
export function createProviderCircuitBreaker(options?: {
  threshold?: number;
  cooldownMs?: number;
  now?: () => number;
}): ProviderCircuitBreaker {
  const threshold = options?.threshold ?? 3;
  const cooldownMs = options?.cooldownMs ?? 60_000;
  const now = options?.now ?? Date.now;
  const state = new Map<string, { failures: number; openUntil: number }>();

  return {
    allow(provider) {
      const entry = state.get(provider);
      if (!entry) return true;
      return entry.openUntil <= now();
    },
    isOpen(provider) {
      const entry = state.get(provider);
      return Boolean(entry && entry.openUntil > now());
    },
    recordSuccess(provider) {
      state.delete(provider);
    },
    recordFailure(provider, longCooldownMs) {
      const entry = state.get(provider) ?? { failures: 0, openUntil: 0 };
      if (longCooldownMs && longCooldownMs > 0) {
        // Deterministic provider failure (402/403/404/410): open at once
        // for the long cooldown instead of burning attempts every request.
        entry.openUntil = now() + longCooldownMs;
        entry.failures = 0;
        state.set(provider, entry);
        return;
      }
      entry.failures += 1;
      if (entry.failures >= threshold) {
        entry.openUntil = now() + cooldownMs;
        entry.failures = 0;
      }
      state.set(provider, entry);
    },
  };
}
