import { useMemo, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronUp, Plus, Search, Star, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getFeaturedProducts, MAX_FEATURED_ITEMS, sortFeaturedProducts } from "@/lib/menu/presentation";
import type { Lang, Product } from "@/lib/menu/types";
import { cn } from "@/lib/utils";
import { getOptimizedImageUrl } from "@/lib/menu/image";

type Props = {
  lang: Lang;
  /** All products in guest menu order (branch/category order). */
  products: Product[];
  busy: boolean;
  onToggleFeatured: (product: Product, value: boolean) => void;
  onMoveFeatured: (id: string, direction: "up" | "down") => void;
};

/**
 * «اختياراتنا (n/6)» — the single place the owner chooses and orders the
 * featured rail. What is listed here, in this order, is what the guest
 * sees (first 6 available), in every theme and in preview.
 */
export function StudioFeaturedManager({ lang, products, busy, onToggleFeatured, onMoveFeatured }: Props) {
  const ar = lang === "ar";
  const [query, setQuery] = useState("");
  const featured = useMemo(() => sortFeaturedProducts(products), [products]);
  const guestVisibleIds = useMemo(
    () => new Set(getFeaturedProducts(products).map((product) => product.id)),
    [products],
  );
  const atLimit = featured.length >= MAX_FEATURED_ITEMS;
  const overLimit = featured.length > MAX_FEATURED_ITEMS;
  const candidates = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return products
      .filter((product) => !product.isFeatured)
      .filter(
        (product) =>
          !needle ||
          [product.nameAr, product.nameEn].some((value) => value.toLowerCase().includes(needle)),
      )
      .slice(0, 8);
  }, [products, query]);

  const name = (product: Product) => (ar ? product.nameAr : product.nameEn || product.nameAr);

  return (
    <section
      data-featured-manager
      aria-labelledby="featured-manager-heading"
      className="grid gap-4 rounded-2xl border border-line bg-paper p-5 shadow-sm sm:p-6"
    >
      <div>
        <h2 id="featured-manager-heading" className="flex items-center gap-2 font-display text-xl font-semibold">
          <Star className="size-5 text-accent" aria-hidden="true" />
          {ar ? "اختياراتنا" : "Our picks"}
          <span className="text-base font-medium text-muted" dir="ltr">
            ({featured.length}/{MAX_FEATURED_ITEMS})
          </span>
        </h2>
        <p className="mt-1 text-sm leading-6 text-muted">
          {ar
            ? "تظهر في أعلى منيوك قبل التصنيفات عند عرض «الكل» — اختر حتى 6 أصناف ورتّبها كما تريد أن يراها الضيف، ويُبرزها مساعد الضيف أيضاً."
            : "Shown at the top of your menu before the categories in the “All” view — pick up to 6 items and order them as guests should see them; the guest assistant highlights them too."}
        </p>
      </div>

      {overLimit ? (
        <p role="alert" className="flex items-start gap-2 rounded-xl border border-warn/40 bg-warn/10 p-3 text-sm leading-6">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {ar
            ? `عندك ${featured.length} أصناف في اختياراتنا — يرى الضيف أول ${MAX_FEATURED_ITEMS} متاحة فقط بالترتيب أدناه. أزل الزائد أو رتّبه؛ لن نحذف شيئاً تلقائياً.`
            : `You have ${featured.length} picks — guests only see the first ${MAX_FEATURED_ITEMS} available, in the order below. Remove or reorder the extras; nothing is deleted automatically.`}
        </p>
      ) : null}

      {featured.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line bg-sand/30 p-4 text-sm text-muted">
          {ar
            ? "لا أصناف مختارة بعد — لن يظهر قسم اختياراتنا للضيف حتى تختار صنفاً من الأسفل."
            : "No picks yet — the Our picks section stays hidden from guests until you choose an item below."}
        </p>
      ) : (
        <ol className="grid gap-2" aria-label={ar ? "أصناف اختياراتنا بترتيب ظهورها" : "Our picks in display order"}>
          {featured.map((product, index) => {
            const warnings: string[] = [];
            if (!product.isAvailable)
              warnings.push(ar ? "نافد — لن يظهر للضيف حتى يعود متاحاً" : "Sold out — hidden from guests until available again");
            else if (!guestVisibleIds.has(product.id))
              warnings.push(ar ? `خارج الستة الظاهرة للضيف` : "Outside the six guests see");
            if (!product.imageUrl?.trim())
              warnings.push(ar ? "بلا صورة — ستظهر بطاقته بلا صورة" : "No image — its card will show without a photo");
            return (
              <li
                key={product.id}
                className={cn(
                  "grid min-w-0 grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-3 rounded-xl border border-line bg-sand/20 p-2.5 sm:flex",
                  !product.isAvailable && "opacity-70",
                )}
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ink text-sm font-semibold text-paper tabular-nums">
                  {index + 1}
                </span>
                {product.imageUrl ? (
                  <img
                    src={getOptimizedImageUrl(product.imageUrl, { width: 192, quality: 72, fit: "crop" })}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    width="44"
                    height="44"
                    className="size-11 shrink-0 rounded-lg object-cover"
                  />
                ) : (
                  <div className="grid size-11 shrink-0 place-items-center rounded-lg bg-sand text-[10px] text-muted">
                    {ar ? "لا صورة" : "No image"}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{name(product)}</p>
                  {warnings.map((warning) => (
                    <p key={warning} className="flex items-center gap-1 text-xs text-warn">
                      <AlertTriangle className="size-3 shrink-0" aria-hidden="true" />
                      {warning}
                    </p>
                  ))}
                </div>
                <span className="col-span-3 flex shrink-0 justify-end gap-1 sm:col-span-auto">
                  <button
                    type="button"
                    disabled={busy || index === 0}
                    onClick={() => onMoveFeatured(product.id, "up")}
                    aria-label={ar ? `تقديم ${name(product)}` : `Move ${name(product)} up`}
                    title={ar ? "تقديم" : "Move up"}
                    className="grid size-11 place-items-center rounded-lg border border-line bg-paper disabled:opacity-40 hover:bg-sand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                  >
                    <ChevronUp className="size-4" />
                  </button>
                  <button
                    type="button"
                    disabled={busy || index === featured.length - 1}
                    onClick={() => onMoveFeatured(product.id, "down")}
                    aria-label={ar ? `تأخير ${name(product)}` : `Move ${name(product)} down`}
                    title={ar ? "تأخير" : "Move down"}
                    className="grid size-11 place-items-center rounded-lg border border-line bg-paper disabled:opacity-40 hover:bg-sand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                  >
                    <ChevronDown className="size-4" />
                  </button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="min-h-11"
                    disabled={busy}
                    onClick={() => onToggleFeatured(product, false)}
                    aria-label={ar ? `إزالة ${name(product)} من اختياراتنا` : `Remove ${name(product)} from Our picks`}
                  >
                    <X className="size-4" aria-hidden="true" />
                    {ar ? "إزالة" : "Remove"}
                  </Button>
                </span>
              </li>
            );
          })}
        </ol>
      )}

      <div className="grid gap-2 border-t border-line pt-4">
        <label className="relative block max-w-md">
          <span className="sr-only">{ar ? "ابحث عن صنف لإضافته إلى اختياراتنا" : "Search an item to add to Our picks"}</span>
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={ar ? "ابحث عن صنف لإضافته…" : "Search an item to add…"}
            className="ps-9"
            disabled={atLimit}
          />
        </label>
        {atLimit ? (
          <p className="text-sm text-muted">
            {ar
              ? `وصلت للحد (${MAX_FEATURED_ITEMS}) — أزل صنفاً أولاً لتضيف غيره.`
              : `Limit reached (${MAX_FEATURED_ITEMS}) — remove an item first to add another.`}
          </p>
        ) : candidates.length === 0 ? (
          <p className="text-sm text-muted">
            {ar ? "لا أصناف مطابقة للإضافة." : "No matching items to add."}
          </p>
        ) : (
          <ul className="flex flex-wrap gap-2" aria-label={ar ? "أصناف يمكن إضافتها" : "Items you can add"}>
            {candidates.map((product) => (
              <li key={product.id}>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onToggleFeatured(product, true)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-paper px-3 text-sm hover:bg-sand disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  <Plus className="size-4" aria-hidden="true" />
                  {name(product)}
                  {!product.isAvailable ? (
                    <span className="text-xs text-muted">{ar ? "(نافد)" : "(sold out)"}</span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
