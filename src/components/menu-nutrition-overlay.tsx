import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { MenuNutritionDisclosure } from "@/components/menu-nutrition-disclosure";
import type { Lang, Product } from "@/lib/menu/types";

const text = (lang: Lang, ar: string, en: string) => lang === "ar" ? ar : en;

function productNameInDialog(dialog: HTMLElement, product: Product, lang: Lang) {
  const name = text(lang, product.nameAr, product.nameEn).trim();
  if (!name) return false;
  return Array.from(dialog.querySelectorAll<HTMLElement>("[aria-label],h1,h2,h3,h4")).some((element) =>
    element.getAttribute("aria-label")?.trim() === name || element.textContent?.trim() === name,
  );
}

function isProductDialog(dialog: HTMLElement, products: Product[], lang: Lang) {
  if (!products.some((item) => productNameInDialog(dialog, item, lang))) return false;
  const content = dialog.textContent ?? "";
  return content.includes(text(lang, "أضف للطلب", "Add to order"));
}

function hideNativeNutrition(dialog: HTMLElement, product: Product, lang: Lang) {
  const allergenLabel = text(lang, "مسببات الحساسية:", "Allergens:");
  const calorieLabel = text(lang, "سعرة حرارية", "calories");
  const sodiumLabel = text(lang, "ملغ صوديوم", "mg sodium");
  const caffeineLabel = text(lang, "ملغ كافيين", "mg caffeine");

  for (const element of Array.from(dialog.querySelectorAll<HTMLElement>("p,li,span"))) {
    if (element.dataset.menuNutritionHidden === "true" || element.closest("[data-menu-nutrition=\"true\"]")) continue;
    const content = element.textContent?.trim() ?? "";
    const hide = content.includes(allergenLabel) ||
      (product.calories != null && content.includes(String(product.calories)) && content.includes(calorieLabel)) ||
      (product.sodiumMg != null && content.includes(String(product.sodiumMg)) && content.includes(sodiumLabel)) ||
      (product.caffeineMg != null && content.includes(String(product.caffeineMg)) && content.includes(caffeineLabel));
    if (hide) {
      element.dataset.menuNutritionHidden = "true";
      element.hidden = true;
    }
  }

  for (const element of Array.from(dialog.querySelectorAll<HTMLElement>("div"))) {
    if (element.dataset.menuNutritionHidden === "true" || element.closest("[data-menu-nutrition=\"true\"]")) continue;
    const content = element.textContent?.trim() ?? "";
    const hasNutritionLabel = content.includes(sodiumLabel) || content.includes(caffeineLabel);
    const hasHiddenNutritionChild = element.querySelector("[data-menu-nutrition-hidden=\"true\"]");
    if (hasNutritionLabel && hasHiddenNutritionChild && element.querySelectorAll("[data-menu-nutrition-hidden=\"true\"]").length === element.querySelectorAll("p,li,span").length) {
      element.dataset.menuNutritionHidden = "true";
      element.hidden = true;
    }
  }
}

export function MenuNutritionOverlay({ products, lang }: { products: Product[]; lang: Lang }) {
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [product, setProduct] = useState<Product | null>(null);

  useEffect(() => {
    let host: HTMLDivElement | null = null;
    const sync = () => {
      if (host && !host.isConnected) host = null;
      const dialogs = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]'));
      const candidate = dialogs.find((dialog) => isProductDialog(dialog, products, lang));

      if (!candidate) {
        if (host) host.remove();
        host = null;
        setTarget(null);
        setProduct(null);
        return;
      }

      const match = products.find((item) => productNameInDialog(candidate, item, lang)) ?? null;
      if (!match) return;

      hideNativeNutrition(candidate, match, lang);
      // Disclosure must come BEFORE the add-to-order decision, not after
      // it: anchor on the item-note field when present, else the add
      // button (climbing past single-child footer wrappers). Previously
      // the host was appended to the dialog body, landing nutrition and
      // allergens below the add button.
      const addLabel = text(lang, "أضف للطلب", "Add to order");
      const addButton = Array.from(candidate.querySelectorAll<HTMLElement>("button"))
        .find((button) => button.textContent?.trim().startsWith(addLabel));
      const noteField = Array.from(candidate.querySelectorAll<HTMLElement>("label"))
        .find((label) => label.querySelector("textarea") && /ملاحظة|note/i.test(label.textContent ?? ""));
      let anchor: HTMLElement | null = noteField ?? addButton ?? null;
      if (anchor === addButton) {
        while (anchor.parentElement && anchor.parentElement !== candidate && anchor.parentElement.children.length === 1) {
          anchor = anchor.parentElement;
        }
      }
      const body = anchor?.parentElement
        ?? candidate.querySelector<HTMLElement>(".taste-dialog-body, [class*='dialog-body'], [class*='signal-dialog'] > div:not(.sticky), section[role='dialog'] > div:last-child")
        ?? candidate;
      if (!host) {
        host = document.createElement("div");
        host.dataset.menuNutritionHost = "true";
      }
      if (anchor && anchor.parentElement === body) {
        if (host.parentElement !== body || host.nextElementSibling !== anchor) body.insertBefore(host, anchor);
      } else if (host.parentElement !== body) {
        body.appendChild(host);
      }
      setTarget(host);
      setProduct(match);
    };

    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["hidden"] });
    return () => {
      observer.disconnect();
      host?.remove();
    };
  }, [products, lang]);

  if (!target || !product) return null;
  return createPortal(<MenuNutritionDisclosure product={product} lang={lang} />, target);
}
