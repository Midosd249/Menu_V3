// Signup intent (Batch B): a theme or plan chosen on a marketing surface
// must survive signup -> email verification -> onboarding instead of being
// dropped. Intent is a client-side preference only: the theme is applied by
// the server during workspace provisioning after re-validation, and a plan
// intent never charges or subscribes anyone — it is remembered so onboarding
// can acknowledge the choice while the 14-day full-feature trial runs.
import { normalizeThemeKey } from "../theme/registry.ts";
import type { ThemeKey } from "../theme/types.ts";
import { COMMERCIAL_PLANS, type CommercialPlan } from "./commercial-catalog.ts";

export type PlanCode = CommercialPlan["code"];

export type SignupIntent = {
  theme: ThemeKey | null;
  plan: PlanCode | null;
};

// Theme key predates this module (Batch A); keep it so stored intent survives.
export const THEME_INTENT_STORAGE_KEY = "menuun-selected-theme";
export const PLAN_INTENT_STORAGE_KEY = "menuun-selected-plan";

export function normalizePlanCode(value: unknown): PlanCode | null {
  if (typeof value !== "string") return null;
  const code = value.trim().toLowerCase();
  return COMMERCIAL_PLANS.some((plan) => plan.code === code) ? (code as PlanCode) : null;
}

/** Parse `?theme=&plan=` from a query string or URLSearchParams. Invalid values are dropped, never trusted. */
export function parseSignupIntent(search: string | URLSearchParams): SignupIntent {
  const params = typeof search === "string" ? new URLSearchParams(search) : search;
  return {
    theme: normalizeThemeKey(params.get("theme")?.trim().toLowerCase()),
    plan: normalizePlanCode(params.get("plan")),
  };
}

export type IntentStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** Persist only the parts that are present; an empty intent leaves storage untouched. */
export function saveSignupIntent(storage: IntentStorage, intent: SignupIntent): void {
  if (intent.theme) storage.setItem(THEME_INTENT_STORAGE_KEY, intent.theme);
  if (intent.plan) storage.setItem(PLAN_INTENT_STORAGE_KEY, intent.plan);
}

export function readSignupIntent(storage: IntentStorage): SignupIntent {
  return {
    theme: normalizeThemeKey(storage.getItem(THEME_INTENT_STORAGE_KEY)),
    plan: normalizePlanCode(storage.getItem(PLAN_INTENT_STORAGE_KEY)),
  };
}

export function clearSignupIntent(storage: IntentStorage): void {
  storage.removeItem(THEME_INTENT_STORAGE_KEY);
  storage.removeItem(PLAN_INTENT_STORAGE_KEY);
}

/** URL intent wins over stored intent; stored fills the gaps. */
export function mergeSignupIntent(fromUrl: SignupIntent, stored: SignupIntent): SignupIntent {
  return { theme: fromUrl.theme ?? stored.theme, plan: fromUrl.plan ?? stored.plan };
}

export function planDisplayName(code: PlanCode, lang: "ar" | "en"): string {
  const plan = COMMERCIAL_PLANS.find((entry) => entry.code === code);
  return plan ? (lang === "ar" ? plan.nameAr : plan.nameEn) : code;
}

/** Browser convenience wrappers; preference only, never an authority source. */
export function readStoredSignupIntent(): SignupIntent {
  try { return readSignupIntent(window.localStorage); } catch { return { theme: null, plan: null }; }
}

export function clearStoredSignupIntent(): void {
  try { clearSignupIntent(window.localStorage); } catch { /* intent already applied */ }
}
