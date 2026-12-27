import { activeOffer, marketingBadge, marketingBadgeLabel, offerBadgeText, soldOutAriaLabel, soldOutLabel } from "@/components/templates/menu-behavior-logic";
import type { Lang, ProductOffer } from "@/lib/menu/types";
import { cn } from "@/lib/utils";

/**
 * Shared badge/placeholder presentation for every theme. Placement is
 * always a stack over the item image (offer first, then sold-out), so a
 * guest reads the same signals in the same place in all five themes.
 */

const badgeClass =
  "pointer-events-none max-w-full truncate rounded-full px-2.5 py-1 text-[11px] font-bold leading-4 text-white shadow-md";

export function SoldOutBadge({ lang, className }: { lang: Lang; className?: string }) {
  return (
    <span className={cn(badgeClass, "bg-black/75 backdrop-blur-sm", className)} data-sold-out-badge aria-label={soldOutAriaLabel(lang)}>
      {soldOutLabel(lang)}
    </span>
  );
}

export function OfferBadge({
  offer,
  lang,
  className,
}: {
  offer?: ProductOffer;
  lang: Lang;
  className?: string;
}) {
  const active = activeOffer(offer);
  if (!active) return null;
  return (
    <span
      className={cn(badgeClass, "menu-offer-badge bg-bad", className)}
      data-public-offer={active.id}
      dir="auto"
    >
      {offerBadgeText(active, lang)}
    </span>
  );
}

/** Offer + sold-out stack pinned over the item image. Parent must be relative. */
export function ProductBadges({
  lang,
  offer,
  soldOut,
  labels,
  className,
}: {
  lang: Lang;
  offer?: ProductOffer;
  soldOut?: boolean;
  /** Owner tags/dietary labels; «جديد»/«الأكثر مبيعاً» become a real badge. */
  labels?: readonly string[];
  className?: string;
}) {
  const marketing = labels ? marketingBadge(labels).kind : null;
  if (!soldOut && !activeOffer(offer) && !marketing) return null;
  return (
    <span
      className={cn(
        "pointer-events-none absolute start-2 top-2 z-10 flex max-w-[calc(100%-1rem)] flex-col items-start gap-1",
        className,
      )}
    >
      <OfferBadge offer={offer} lang={lang} />
      {soldOut ? <SoldOutBadge lang={lang} /> : null}
      {marketing ? (
        <span className={cn(badgeClass, "menu-marketing-badge bg-ink")} data-marketing-badge={marketing}>
          {marketingBadgeLabel(marketing, lang)}
        </span>
      ) : null}
    </span>
  );
}

/**
 * Unified no-image / failed-image placeholder: the dish initial in a
 * quiet ring, tinted by the surrounding theme surface. No "dish image"
 * label text in any theme.
 */
export function DishPlaceholder({ name }: { name: string }) {
  const initial = [...name.trim()][0] ?? "م";
  return (
    <span
      aria-hidden="true"
      className="grid size-11 place-items-center rounded-full border border-current/20 text-lg font-semibold opacity-50"
    >
      {initial}
    </span>
  );
}
