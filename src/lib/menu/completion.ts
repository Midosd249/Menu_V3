import type { Branch, Category, Product, Tenant } from "./types";

/**
 * Menu-completion checklist derivation (activation Phase 2).
 *
 * Pure rules over the existing Studio snapshot — no migration, no new
 * persisted state. Publish guard on the server (owner.ts updateTenant)
 * requires >= 1 category and >= 1 available product; SUGGESTED_ITEMS is
 * encouragement only, never a new technical gate.
 */
export const SUGGESTED_AVAILABLE_ITEMS = 5;

export type CompletionStepKey = "identity" | "menu" | "preview" | "publish" | "share";
export type CompletionStepState = "done" | "current" | "locked";

export type CompletionStep = {
  key: CompletionStepKey;
  state: CompletionStepState;
  href: string;
};

export type MenuCompletion = {
  steps: CompletionStep[];
  completedCount: number;
  progressPercent: number;
  /** First step that needs action; null when published (checklist shrinks). */
  nextStep: CompletionStep | null;
  /** True once published: render the compact share strip, not the full card. */
  isComplete: boolean;
  menuEmpty: boolean;
  availableProductCount: number;
  activeCategoryCount: number;
  /** Server publish guard mirror: >=1 category (any) and >=1 available product. */
  publishReady: boolean;
  suggestedItems: number;
  /** Sample menu still present: preview/publish/QR are tryable, but the
   * menu step only counts as done once real items replace the sample. */
  hasSampleMenu: boolean;
  sampleProductCount: number;
};

type CompletionInput = {
  tenant: Pick<Tenant, "nameAr" | "logoUrl" | "coverUrl" | "isPublished">;
  branches: Array<Pick<Branch, "isActive">>;
  categories: Array<Pick<Category, "isActive" | "isSample">>;
  products: Array<Pick<Product, "isAvailable" | "isSample">>;
};

export function deriveMenuCompletion(input: CompletionInput): MenuCompletion {
  const { tenant, branches, categories, products } = input;
  const realProducts = products.filter((p) => !p.isSample);
  const sampleProductCount = products.length - realProducts.length;
  const hasSampleMenu = sampleProductCount > 0;
  const availableProductCount = realProducts.filter((p) => p.isAvailable).length;
  const activeCategoryCount = categories.filter((c) => c.isActive && !c.isSample).length;
  const menuEmpty = realProducts.length === 0;
  const menuReady = activeCategoryCount > 0 && availableProductCount > 0;
  // The server publish guard counts any available product, sample
  // included, so trying publish/QR with the sample stays possible.
  const publishReady = categories.length > 0 && products.some((p) => p.isAvailable);
  const identityReady = tenant.nameAr.trim().length > 0 && (tenant.logoUrl.trim().length > 0 || tenant.coverUrl.trim().length > 0);
  const hasActiveBranch = branches.some((b) => b.isActive);
  const published = tenant.isPublished;

  // Preview cannot be observed from persisted data; it counts as done once
  // published, and is the current step while a ready menu is unpublished.
  const done: Record<CompletionStepKey, boolean> = {
    identity: identityReady && hasActiveBranch,
    menu: menuReady,
    preview: published,
    publish: published,
    share: false, // sharing is not derivable; it is the post-publish action
  };
  const hrefs: Record<CompletionStepKey, string> = {
    identity: "/studio/brand",
    menu: menuEmpty ? "/studio/import" : "/studio/menu",
    preview: "/studio/preview",
    publish: "/studio/settings#publishing",
    share: "/studio/qr",
  };
  const order: CompletionStepKey[] = ["identity", "menu", "preview", "publish", "share"];

  // Identity never gates the menu: an empty menu's next step is import,
  // even without a logo. Preview/publish unlock with a ready menu;
  // share unlocks with publishing.
  const unlocked: Record<CompletionStepKey, boolean> = {
    identity: true,
    menu: true,
    preview: menuReady || hasSampleMenu || published,
    publish: menuReady || hasSampleMenu || published,
    share: published,
  };
  const steps: CompletionStep[] = order.map((key) => {
    if (done[key]) return { key, state: "done", href: hrefs[key] };
    return { key, state: unlocked[key] ? "current" : "locked", href: hrefs[key] };
  });
  const priority: CompletionStepKey[] = ["menu", "preview", "publish", "identity", "share"];

  const completedCount = steps.filter((s) => s.state === "done").length;
  return {
    steps,
    completedCount,
    progressPercent: Math.round((completedCount / steps.length) * 100),
    nextStep: published ? null : (priority.map((k) => steps.find((s) => s.key === k)).find((s) => s?.state === "current") ?? null),
    isComplete: published,
    menuEmpty,
    availableProductCount,
    activeCategoryCount,
    publishReady,
    suggestedItems: SUGGESTED_AVAILABLE_ITEMS,
    hasSampleMenu,
    sampleProductCount,
  };
}
