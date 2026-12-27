import { Link } from "@tanstack/react-router";
import { CheckCircle2, ChevronDown, ChevronUp, Eye, FileUp, Plus, Settings2, SlidersHorizontal, UtensilsCrossed, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { copy, t } from "@/lib/menu/i18n";
import type { Category, Product, StudioSnapshot } from "@/lib/menu/types";
import { cn, formatSar } from "@/lib/utils";
import { getOptimizedImageUrl } from "@/lib/menu/image";
import { calculateOffer, describeOffer, getOfferState, offerStateLabel } from "@/lib/menu/offers";
import { StudioFeaturedManager } from "@/components/studio-featured-manager";
import { featuredPosition } from "@/lib/menu/presentation";
import type { ProductOffer } from "@/lib/menu/types";
import type { Lang } from "@/lib/menu/types";

type AvailabilityFilter = "all" | "available" | "unavailable";

type Props = {
  lang: Lang;
  snapshot: StudioSnapshot;
  products: Product[];
  categories: Category[];
  branchId: string;
  canReorder: boolean;
  orderingBusy: boolean;
  query: string;
  catFilter: string;
  availabilityFilter: AvailabilityFilter;
  menuQaBusy: boolean;
  onQueryChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onAvailabilityChange: (value: AvailabilityFilter) => void;
  onAddProduct: () => void;
  onAddCategory: () => void;
  onReviewMenu: () => void;
  onEditProduct: (product: Product) => void;
  onToggleAvailability: (product: Product) => void;
  onEditCategory: () => void;
  onDeleteCategory: () => void;
  onBranchChange: (value: string) => void;
  onMoveCategory: (id: string, direction: "up" | "down") => void;
  onMoveProduct: (id: string, categoryId: string, direction: "up" | "down") => void;
  /** All products in guest menu order, for the «اختياراتنا» manager. */
  orderedProducts?: Product[];
  featuredOnly?: boolean;
  featuredBusy?: boolean;
  onFeaturedOnlyChange?: (value: boolean) => void;
  onToggleFeatured?: (product: Product, value: boolean) => void;
  onMoveFeatured?: (id: string, direction: "up" | "down") => void;
};

function ActionLink({ to, icon: Icon, label }: { to: "/studio/options" | "/studio/import" | "/studio/preview" | "/studio/qr"; icon: typeof SlidersHorizontal; label: string }) {
  return (
    <Link
      to={to}
      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-paper px-3 text-sm font-medium text-ink-soft transition hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Icon className="size-4" />
      {label}
    </Link>
  );
}

function OfferBadge({ offer, lang }: { offer: ProductOffer; lang: Lang }) {
  const state = getOfferState(offer);
  return (
    <span
      className={cn(
        "inline-flex min-h-6 items-center rounded-full border px-2 text-[11px] font-medium",
        state === "active" ? "border-accent/40 bg-accent/10 text-accent" : "border-line bg-sand/60 text-muted",
      )}
      title={offerStateLabel(state, lang)}
    >
      {describeOffer(offer, lang)}
      {state !== "active" ? <span className="ms-1 opacity-80">· {offerStateLabel(state, lang)}</span> : null}
    </span>
  );
}

function PriceCell({ product, offer, lang }: { product: Product; offer?: ProductOffer; lang: Lang }) {
  const active = offer && getOfferState(offer) === "active" ? offer : undefined;
  const salePrice = active && active.offerType !== "bogo"
    ? calculateOffer(product.price, 0, 1, active).discountedBaseUnitPrice
    : null;
  return (
    <span className="grid justify-items-start gap-1">
      <span className="flex flex-wrap items-baseline gap-1.5 whitespace-nowrap font-medium tabular-nums">
        {formatSar(salePrice ?? product.price, lang)}
        {salePrice != null && salePrice !== product.price ? (
          <del className="text-xs font-normal text-muted tabular-nums">{formatSar(product.price, lang)}</del>
        ) : null}
      </span>
      {offer ? <OfferBadge offer={offer} lang={lang} /> : null}
    </span>
  );
}

function AvailabilityBadge({ product, lang }: { product: Product; lang: Lang }) {
  return (
    <span className={cn("inline-flex min-h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium", product.isAvailable ? "border-good/30 bg-good/10 text-good" : "border-bad/30 bg-bad/10 text-bad")}>
      {product.isAvailable ? <CheckCircle2 className="size-3.5" /> : <XCircle className="size-3.5" />}
      {product.isAvailable ? t(copy.studio.available, lang) : lang === "ar" ? "نفد / غير متاح" : "Sold out"}
    </span>
  );
}

export function StudioMenuWorkspace({
  lang,
  snapshot,
  products,
  categories,
  branchId,
  canReorder,
  orderingBusy,
  query,
  catFilter,
  availabilityFilter,
  menuQaBusy,
  onQueryChange,
  onCategoryChange,
  onAvailabilityChange,
  onAddProduct,
  onAddCategory,
  onReviewMenu,
  onEditProduct,
  onToggleAvailability,
  onEditCategory,
  onDeleteCategory,
  onBranchChange,
  onMoveCategory,
  onMoveProduct,
  orderedProducts,
  featuredOnly = false,
  featuredBusy = false,
  onFeaturedOnlyChange,
  onToggleFeatured,
  onMoveFeatured,
}: Props) {
  const allOrdered = orderedProducts ?? snapshot.products;
  const featuredBadge = (product: Product) => {
    if (!product.isFeatured) return null;
    const position = featuredPosition(allOrdered, product.id);
    return lang === "ar" ? `اختياراتنا${position ? ` · ${position}` : ""}` : `Our picks${position ? ` · ${position}` : ""}`;
  };
  const unavailableCount = snapshot.products.filter((product) => !product.isAvailable).length;
  const attentionCount = snapshot.health.attention.length;
  const publicationLabel = snapshot.tenant.isPublished
    ? lang === "ar" ? "منشور" : "Published"
    : lang === "ar" ? "مسودة" : "Draft";
  const readinessLabel = attentionCount > 0
    ? lang === "ar" ? "يحتاج مراجعة" : "Needs review"
    : lang === "ar" ? "لا توجد ملاحظات" : "No attention items";

  return (
    <div className="mx-auto grid max-w-6xl gap-6">
      <header className="grid gap-4 rounded-2xl border border-line bg-paper p-5 shadow-sm sm:p-6">
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-accent">
              <UtensilsCrossed className="size-4" />
              {lang === "ar" ? "مساحة عمل القائمة" : "Menu Workspace"}
            </div>
            <h1 className="mt-2 font-display text-2xl font-semibold sm:text-3xl">{t(copy.nav.menu, lang)}</h1>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">
              {lang === "ar" ? "أدر ما يراه الضيوف، راجع جاهزية القائمة، ونفّذ التغييرات اليومية من مكان واحد." : "Manage what guests see, review menu readiness, and handle daily changes from one focused workspace."}
            </p>
            <p className="mt-2 text-xs text-muted">
              {lang === "ar" ? snapshot.tenant.nameAr : snapshot.tenant.nameEn || snapshot.tenant.nameAr}
            </p>
            <label className="mt-2 grid max-w-sm gap-1 text-xs text-muted">
              <span>{lang === "ar" ? "الفرع الذي تعدّل ترتيبه" : "Branch whose menu order you are editing"}</span>
              <select value={branchId} onChange={(event) => onBranchChange(event.target.value)} disabled={!canReorder || orderingBusy || snapshot.branches.length === 0} className="h-11 rounded-xl border border-line bg-paper px-3 text-sm text-ink">
                {snapshot.branches.filter((branch) => branch.isActive).map((branch) => <option key={branch.id} value={branch.id}>{lang === "ar" ? branch.nameAr : branch.nameEn || branch.nameAr}</option>)}
              </select>
            </label>
          </div>
          <div className="flex w-full min-w-0 max-w-full flex-wrap gap-2 sm:w-auto">
            <Button type="button" variant="outline" className="min-h-11" disabled={menuQaBusy} onClick={onReviewMenu}>
              {menuQaBusy ? t(copy.state.loading, lang) : lang === "ar" ? "مراجعة القائمة" : "Review menu"}
            </Button>
            <Button type="button" variant="outline" onClick={onAddCategory}>
              {t(copy.studio.addCategory, lang)}
            </Button>
            <Button type="button" onClick={onAddProduct}>
              <Plus className="size-4" />
              {t(copy.studio.addProduct, lang)}
            </Button>
          </div>
        </div>

        <div className="grid gap-3 border-t border-line pt-4 sm:grid-cols-4">
          <div className="min-w-0">
            <p className="text-xs text-muted">{t(copy.studio.products, lang)}</p>
            <p className="mt-1 text-lg font-semibold tabular-nums">{snapshot.products.length}</p>
          </div>
          <div className="min-w-0">
            <p className="text-xs text-muted">{t(copy.studio.categories, lang)}</p>
            <p className="mt-1 text-lg font-semibold tabular-nums">{snapshot.categories.length}</p>
          </div>
          <div className="min-w-0">
            <p className="text-xs text-muted">{lang === "ar" ? "غير متاح" : "Unavailable"}</p>
            <p className="mt-1 text-lg font-semibold tabular-nums">{unavailableCount}</p>
          </div>
          <div className="min-w-0">
            <p className="text-xs text-muted">{lang === "ar" ? "حالة القائمة" : "Menu state"}</p>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm font-semibold">
              {snapshot.tenant.isPublished ? <CheckCircle2 className="size-4 text-good" /> : <XCircle className="size-4 text-warn" />}
              <span>{publicationLabel}</span>
              <span className="font-normal text-muted">· {readinessLabel}</span>
            </div>
          </div>
        </div>
      </header>

      <nav aria-label={lang === "ar" ? "أدوات القائمة" : "Menu tools"} className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
        <ActionLink to="/studio/options" icon={SlidersHorizontal} label={lang === "ar" ? "الخيارات" : "Options"} />
        <ActionLink to="/studio/import" icon={FileUp} label={lang === "ar" ? "الاستيراد" : "Import"} />
        <ActionLink to="/studio/preview" icon={Eye} label={lang === "ar" ? "المعاينة" : "Preview"} />
        <ActionLink to="/studio/qr" icon={Settings2} label={lang === "ar" ? "رمز QR" : "QR"} />
      </nav>

      {onToggleFeatured && onMoveFeatured ? (
        <StudioFeaturedManager
          lang={lang}
          products={allOrdered}
          busy={featuredBusy}
          onToggleFeatured={onToggleFeatured}
          onMoveFeatured={onMoveFeatured}
        />
      ) : null}

      <section aria-labelledby="menu-items-heading" className="grid gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="menu-items-heading" className="font-display text-xl font-semibold">{lang === "ar" ? "الأصناف" : "Items"}</h2>
            <p className="text-sm text-muted">{lang === "ar" ? "ابحث، صفِّ حسب التصنيف والتوفر، ثم عدّل الصنف من التدفق الحالي." : "Search, filter by category and availability, then edit items using the existing flow."}</p>
          </div>
          <div className="flex min-w-0 flex-1 flex-wrap justify-end gap-2 sm:flex-none">
            <label className="min-w-[15rem] flex-1 sm:flex-none">
              <span className="sr-only">{t(copy.studio.searchItems, lang)}</span>
              <Input value={query} onChange={(event) => onQueryChange(event.target.value)} placeholder={t(copy.studio.searchItems, lang)} aria-label={t(copy.studio.searchItems, lang)} />
            </label>
          </div>
        </div>

        <div className="flex gap-2 overflow-x-auto no-scrollbar" aria-label={lang === "ar" ? "التصنيفات" : "Categories"}>
          <button type="button" onClick={() => onCategoryChange("all")} aria-pressed={catFilter === "all"} className={cn("min-h-11 shrink-0 rounded-full px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", catFilter === "all" ? "bg-ink text-paper" : "bg-sand text-ink-soft")}>{t(copy.menu.all, lang)}</button>
          {categories.map((category) => (
            <button key={category.id} type="button" onClick={() => onCategoryChange(category.id)} aria-pressed={catFilter === category.id} className={cn("min-h-11 shrink-0 rounded-full px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", catFilter === category.id ? "bg-ink text-paper" : "bg-sand text-ink-soft")}>{lang === "ar" ? category.nameAr : category.nameEn || category.nameAr}</button>
          ))}
        </div>

        {canReorder && categories.length > 1 ? (
          <div className="grid gap-2 rounded-xl border border-line bg-sand/20 p-3" aria-label={lang === "ar" ? "ترتيب التصنيفات" : "Category ordering"}>
            <div className="flex items-center justify-between gap-3">
              <div><p className="text-sm font-semibold">{lang === "ar" ? "ترتيب التصنيفات" : "Category order"}</p><p className="text-xs text-muted">{lang === "ar" ? "استخدم الأسهم لتحريك التصنيف للأعلى أو للأسفل." : "Use the arrows to move a category up or down."}</p></div>
              {orderingBusy ? <span className="text-xs text-muted">{lang === "ar" ? "جارٍ الحفظ…" : "Saving…"}</span> : null}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {categories.map((category, index) => <div key={category.id} className="flex items-center justify-between gap-2 rounded-lg border border-line bg-paper px-3 py-2"><span className="min-w-0 truncate text-sm font-medium">{lang === "ar" ? category.nameAr : category.nameEn || category.nameAr}</span><span className="flex shrink-0 gap-1">
                <button type="button" disabled={orderingBusy || index === 0} onClick={() => onMoveCategory(category.id, "up")} aria-label={lang === "ar" ? "تحريك للأعلى" : "Move up"} title={lang === "ar" ? "للأعلى" : "Move up"} className="grid size-11 place-items-center rounded-lg border border-line disabled:opacity-40 hover:bg-sand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"><ChevronUp className="size-4" /></button>
                <button type="button" disabled={orderingBusy || index === categories.length - 1} onClick={() => onMoveCategory(category.id, "down")} aria-label={lang === "ar" ? "تحريك للأسفل" : "Move down"} title={lang === "ar" ? "للأسفل" : "Move down"} className="grid size-11 place-items-center rounded-lg border border-line disabled:opacity-40 hover:bg-sand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"><ChevronDown className="size-4" /></button>
              </span></div>)}
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2" aria-label={lang === "ar" ? "حالة التوفر" : "Availability"}>
          {onFeaturedOnlyChange ? (
            <button type="button" onClick={() => onFeaturedOnlyChange(!featuredOnly)} aria-pressed={featuredOnly} className={cn("min-h-11 rounded-lg border px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", featuredOnly ? "border-ink bg-ink text-paper" : "border-line bg-paper text-ink-soft hover:bg-sand")}>
              {lang === "ar" ? "اختياراتنا فقط" : "Our picks only"}
            </button>
          ) : null}
          {(["all", "available", "unavailable"] as AvailabilityFilter[]).map((value) => {
            const label = value === "all" ? lang === "ar" ? "الكل" : "All" : value === "available" ? lang === "ar" ? "متاح" : "Available" : lang === "ar" ? "غير متاح" : "Unavailable";
            return <button key={value} type="button" onClick={() => onAvailabilityChange(value)} aria-pressed={availabilityFilter === value} className={cn("min-h-11 rounded-lg border px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", availabilityFilter === value ? "border-ink bg-ink text-paper" : "border-line bg-paper text-ink-soft hover:bg-sand")}>{label}</button>;
          })}
        </div>

        {snapshot.categories.length === 0 ? (
          <div className="rounded-2xl border border-line bg-sand/40 p-5 sm:p-6">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">{lang === "ar" ? "الخطوة الأولى" : "First step"}</p>
              <h3 className="mt-2 font-display text-xl font-semibold">{lang === "ar" ? "أنشئ أول تصنيف لقائمتك" : "Create your first menu category"}</h3>
              <p className="mt-2 text-sm leading-6 text-muted">{lang === "ar" ? "ابدأ بهيكل بسيط مثل المقبلات أو الأطباق الرئيسية أو المشروبات. بعد حفظ التصنيف، يمكنك إضافة أول صنف إليه. لا نعرض بيانات تجريبية تلقائياً." : "Start with a simple structure such as starters, mains, or drinks. After saving the category, add your first item to it. We never create sample production data automatically."}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button type="button" onClick={onAddCategory}>{t(copy.studio.addCategory, lang)}</Button>
                <Link to="/studio/import" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-paper px-4 text-sm font-medium text-ink-soft hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{lang === "ar" ? "لدي قائمة جاهزة؟ استوردها" : "Already have a menu? Import it"}</Link>
              </div>
            </div>
          </div>
        ) : snapshot.products.length === 0 ? (
          <div className="rounded-2xl border border-line bg-sand/40 p-5 sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent">{lang === "ar" ? "الخطوة الثانية" : "Second step"}</p>
            <h3 className="mt-2 font-display text-xl font-semibold">{lang === "ar" ? "أضف أول صنف حقيقي" : "Add your first real item"}</h3>
            <p className="mt-2 text-sm leading-6 text-muted">{lang === "ar" ? "التصنيفات جاهزة. أضف اسماً وسعراً على الأقل، ثم أكمل الوصف والصورة وبقية التفاصيل متى أردت." : "Your categories are ready. Add at least a name and price, then complete the description, image, and other details when ready."}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button type="button" onClick={onAddProduct}>{t(copy.studio.addProduct, lang)}</Button>
              <Link to="/studio/import" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-paper px-4 text-sm font-medium text-ink-soft hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{lang === "ar" ? "استيراد قائمة جاهزة" : "Import an existing menu"}</Link>
            </div>
          </div>
        ) : products.length === 0 ? (
          <div className="rounded-2xl border border-line p-5">
            <h3 className="font-medium">{lang === "ar" ? "لا توجد أصناف مطابقة" : "No matching items"}</h3>
            <p className="mt-1 text-sm text-muted">{lang === "ar" ? "جرّب تغيير البحث أو الفلاتر، أو أضف صنفاً جديداً." : "Try changing the search or filters, or add a new item."}</p>
            <Button type="button" className="mt-3" variant="outline" onClick={onAddProduct}>{t(copy.studio.addProduct, lang)}</Button>
          </div>
        ) : (
          <>
          {/* Mobile: one card per item so price, sold-out state and offer are
              visible without horizontal scrolling (the 680px table hid them). */}
          <ul className="grid gap-3 md:hidden">
            {products.map((product) => {
              const category = snapshot.categories.find((item) => item.id === product.categoryId);
              return (
                <li key={product.id} className="grid gap-3 rounded-2xl border border-line bg-paper p-3">
                  <div className="flex min-w-0 items-start gap-3">
                    {product.imageUrl ? <img src={getOptimizedImageUrl(product.imageUrl, { width: 192, quality: 72, fit: "crop" })} alt="" loading="lazy" decoding="async" width="48" height="48" className="size-12 shrink-0 rounded-lg object-cover" /> : <div className="grid size-12 shrink-0 place-items-center rounded-lg bg-sand text-[10px] text-muted">{t(copy.studio.noImage, lang)}</div>}
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{lang === "ar" ? product.nameAr : product.nameEn || product.nameAr}</p>
                      <p className="truncate text-xs text-muted">
                        {category ? (lang === "ar" ? category.nameAr : category.nameEn || category.nameAr) : lang === "ar" ? "بدون تصنيف" : "No category"}
                        {featuredBadge(product) ? ` · ${featuredBadge(product)}` : ""}
                      </p>
                      <div className="mt-1.5"><PriceCell product={product} offer={snapshot.productOffers?.[product.id]} lang={lang} /></div>
                    </div>
                    <AvailabilityBadge product={product} lang={lang} />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" size="sm" variant="outline" className="min-h-11 flex-1" onClick={() => onEditProduct(product)}>{lang === "ar" ? "تعديل" : "Edit"}</Button>
                    <Button type="button" size="sm" variant="ghost" className="min-h-11 flex-1" aria-pressed={!product.isAvailable} onClick={() => onToggleAvailability(product)}>
                      {product.isAvailable ? (lang === "ar" ? "تعليم كنافد" : "Mark sold out") : lang === "ar" ? "إعادة الإتاحة" : "Make available"}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="hidden overflow-x-auto rounded-2xl border border-line md:block">
            <table className="w-full min-w-[680px] border-collapse text-sm">
              <thead className="bg-sand/40 text-xs text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 text-start font-medium">{lang === "ar" ? "الصنف" : "Item"}</th>
                  <th scope="col" className="px-4 py-3 text-start font-medium">{t(copy.studio.categories, lang)}</th>
                  <th scope="col" className="px-4 py-3 text-start font-medium">{t(copy.studio.price, lang)}</th>
                  <th scope="col" className="px-4 py-3 text-start font-medium">{lang === "ar" ? "التوفر" : "Availability"}</th>
                  <th scope="col" className="px-4 py-3 text-end font-medium">{lang === "ar" ? "الترتيب / الإجراء" : "Order / Action"}</th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => {
                  const category = snapshot.categories.find((item) => item.id === product.categoryId);
                  return (
                    <tr key={product.id} className="border-t border-line align-middle">
                      <td className="px-4 py-3">
                        <div className="flex min-w-0 items-center gap-3">
                          {product.imageUrl ? <img src={getOptimizedImageUrl(product.imageUrl, { width: 192, quality: 72, fit: "crop" })} alt="" loading="lazy" decoding="async" width="48" height="48" className="size-12 shrink-0 rounded-lg object-cover" /> : <div className="grid size-12 shrink-0 place-items-center rounded-lg bg-sand text-[10px] text-muted">{t(copy.studio.noImage, lang)}</div>}
                          <div className="min-w-0">
                            <p className="truncate font-medium">{lang === "ar" ? product.nameAr : product.nameEn || product.nameAr}</p>
                            {product.nameAr && product.nameEn && lang === "ar" ? <p dir="ltr" className="truncate text-xs text-muted">{product.nameEn}</p> : null}
                            {featuredBadge(product) ? <span className="text-[11px] text-accent">{featuredBadge(product)}</span> : null}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-muted">{category ? lang === "ar" ? category.nameAr : category.nameEn || category.nameAr : lang === "ar" ? "بدون تصنيف" : "No category"}</td>
                      <td className="px-4 py-3"><PriceCell product={product} offer={snapshot.productOffers?.[product.id]} lang={lang} /></td>
                      <td className="px-4 py-3"><AvailabilityBadge product={product} lang={lang} /></td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap justify-end gap-2">
                          {canReorder && catFilter !== "all" && !query.trim() && availabilityFilter === "all" ? <span className="flex gap-1" aria-label={lang === "ar" ? "ترتيب الصنف" : "Item order"}><button type="button" disabled={orderingBusy || products.findIndex((item) => item.id === product.id) === 0} onClick={() => onMoveProduct(product.id, catFilter, "up")} aria-label={lang === "ar" ? "تحريك للأعلى" : "Move up"} title={lang === "ar" ? "للأعلى" : "Move up"} className="grid size-11 place-items-center rounded-lg border border-line disabled:opacity-40 hover:bg-sand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"><ChevronUp className="size-4" /></button><button type="button" disabled={orderingBusy || products.findIndex((item) => item.id === product.id) === products.length - 1} onClick={() => onMoveProduct(product.id, catFilter, "down")} aria-label={lang === "ar" ? "تحريك للأسفل" : "Move down"} title={lang === "ar" ? "للأسفل" : "Move down"} className="grid size-11 place-items-center rounded-lg border border-line disabled:opacity-40 hover:bg-sand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"><ChevronDown className="size-4" /></button></span> : null}
                          <Button type="button" size="sm" variant="outline" className="min-h-11" onClick={() => onEditProduct(product)}>{lang === "ar" ? "تعديل" : "Edit"}</Button>
                          <Button type="button" size="sm" variant="ghost" className="min-h-11" onClick={() => onToggleAvailability(product)}>{product.isAvailable ? lang === "ar" ? "تعليم كنافد" : "Mark sold out" : lang === "ar" ? "إعادة الإتاحة" : "Make available"}</Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>

      {catFilter !== "all" && snapshot.categories.some((category) => category.id === catFilter) ? (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-sand/30 p-4" aria-label={lang === "ar" ? "إجراءات التصنيف" : "Category actions"}>
          <div>
            <p className="text-sm font-medium">{lang === "ar" ? "إدارة التصنيف الحالي" : "Manage current category"}</p>
            <p className="text-xs text-muted">{lang === "ar" ? "استخدم التدفق الحالي للتعديل أو الحذف." : "Use the existing edit or delete flow."}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={onEditCategory}>{lang === "ar" ? "تعديل التصنيف" : "Edit category"}</Button>
            <Button type="button" variant="ghost" size="sm" className="min-h-11" onClick={onDeleteCategory}>{t(copy.studio.delete, lang)}</Button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
