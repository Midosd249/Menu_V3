import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Clock3, MapPin, Minus, Plus, Search, ShoppingBag, Sparkles, X } from "lucide-react";
import { LangToggle } from "@/components/lang-toggle";
import { ShareMenuButton } from "@/components/share-menu-button";
import { OrderReceiptButton } from "@/components/order-receipt";
import { OrderRatingPrompt } from "@/components/order-rating-prompt";
import { MenuBadge, MenuMedia, MenuPrice } from "@/components/menu";
import { PublicActionLinks } from "@/components/public-action-links";
import { useLang } from "@/lib/lang";
import { getFeaturedProducts, isDuplicateBestSellerSection } from "@/lib/menu/presentation";
import { PublicOffersFilter } from "@/components/public-offer-filter";
import { getQuickAddDecision, quickAddKey } from "@/lib/menu/quick-add";
import { recordPublicEvent } from "@/lib/menu/public";
import { submitPublicOrder } from "@/lib/menu/order-public";
import type { Lang, Product, ProductOffer, ProductOptions, PublicMenu } from "@/lib/menu/types";
import { calculateOffer, getActiveOfferProductIds, isOfferCurrentlyActive, OFFERS_FILTER_ID } from "@/lib/menu/offers";
import { arabicCount, cn, formatSar, weekdayLabel } from "@/lib/utils";
import { listenForPublicMenuProductDetails } from "@/lib/menu/public-menu-events";
import { menuSearchMatches } from "@/lib/menu/search-normalize";
import { useModalAccessibility } from "@/components/use-modal-accessibility";
import { DishPlaceholder, ProductBadges } from "@/components/templates/menu-behavior";
import { cartLineSavings, cartLineTotal, cartOptionLabels, cartSavings, cartTotal as cartTotalOf, defaultRequiredSelections, marketingBadge, offerBadgeText, openStatus, previewOrderNote } from "@/components/templates/menu-behavior-logic";

const text = (lang: Lang, ar: string, en: string) => lang === "ar" ? ar || en : en || ar;

type CartItem = { key: string; product: Product; options: ProductOptions; variantId: string; modifierOptionIds: string[]; note: string; unitPrice: number; bogoBaseUnitPrice?: number; quantity: number };

type Props = { menu: PublicMenu; preview?: boolean };

function tasteProductBadges(product: Product): string[] { return marketingBadge(product.dietaryLabels).rest; }

function ProductSheet({ lang, product, options, offer, close, add, submitting }: { lang: Lang; product: Product; options?: ProductOptions; offer?: ProductOffer; close: () => void; add: (item: CartItem) => void; submitting: boolean }) {
  const variants = options?.variants.filter((v) => v.isAvailable) ?? [];
  const groups = options?.groups.filter((g) => g.isActive) ?? [];
  const [variantId, setVariantId] = useState(variants[0]?.id ?? "");
  const [selected, setSelected] = useState<string[]>(() => defaultRequiredSelections(options));
  const [itemNote, setItemNote] = useState("");
  const [error, setError] = useState("");
  useEffect(() => { setError(""); }, [selected]);
  const basePrice = variants.find((v) => v.id === variantId)?.price ?? product.price;
  const optionTotal = (options?.options ?? []).filter((o) => selected.includes(o.id)).reduce((sum, o) => sum + o.priceDelta, 0);
  const activeOffer = offer && isOfferCurrentlyActive(offer) ? offer : null;
  const pricing = activeOffer ? calculateOffer(basePrice, optionTotal, 1, activeOffer) : null;
  const total = pricing?.discountedBaseUnitPrice != null ? pricing.discountedBaseUnitPrice + optionTotal : basePrice + optionTotal;
  const toggle = (groupId: string, optionId: string, max: number) => setSelected((current) => {
    if (current.includes(optionId)) return current.filter((id) => id !== optionId);
    const count = current.filter((id) => (options?.options ?? []).some((o) => o.id === id && o.groupId === groupId)).length;
    return count >= max ? current : [...current, optionId];
  });
  const optionsIncomplete = groups.some((group) => { const count = selected.filter((id) => (options?.options ?? []).some((o) => o.id === id && o.groupId === group.id)).length; return count < group.minSelect || count > group.maxSelect; });
  const confirm = () => {
    for (const group of groups) {
      const count = selected.filter((id) => (options?.options ?? []).some((o) => o.id === id && o.groupId === group.id)).length;
      if (count < group.minSelect || count > group.maxSelect) {
        setError(text(lang, `أكمل اختيار «${group.nameAr}»`, `Complete “${group.nameEn || group.nameAr}”`));
        return;
      }
    }
    const note = itemNote.trim().slice(0, 500);
    add({ key: `${product.id}:${variantId}:${[...selected].sort().join(",")}:${note}`, product, options: options ?? { variants: [], groups: [], options: [] }, variantId, modifierOptionIds: [...selected].sort(), note, unitPrice: total, bogoBaseUnitPrice: activeOffer?.offerType === "bogo" ? basePrice : undefined, quantity: 1 });
    close();
  };
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useModalAccessibility(true, close, dialogRef, closeRef);
  return (
    <div className="taste-dialog-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <section ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="taste-product-title" className="taste-dialog">
        <header className="taste-dialog-header"><span>{text(lang, "تفاصيل الصنف", "Item details")}</span><button ref={closeRef} type="button" onClick={close} aria-label={text(lang, "إغلاق", "Close")}><X className="size-5" /></button></header>
        <div className="taste-dialog-body">
          <MenuMedia src={product.imageUrl} alt={text(lang, product.nameAr, product.nameEn)} imageWidth={960} imageWidths={[480, 640, 960]} sizes="(min-width: 640px) 32rem, calc(100vw - 2rem)" className="taste-dialog-image" eager fallback={<DishPlaceholder name={text(lang, product.nameAr, product.nameEn)} />} />
          <div className="taste-dialog-title-row"><div><h2 id="taste-product-title">{text(lang, product.nameAr, product.nameEn)}</h2><p>{text(lang, product.descriptionAr, product.descriptionEn)}</p></div><div className="taste-offer-price grid justify-items-end gap-1">{pricing && activeOffer?.offerType !== "bogo" ? <del className="text-sm opacity-80 decoration-2 px-1" data-public-offer-original><MenuPrice price={basePrice} currency={product.currency} lang={lang} /></del> : null}<MenuPrice price={activeOffer?.offerType === "bogo" ? basePrice + optionTotal : total} currency={product.currency} lang={lang} className="taste-dialog-price" />{activeOffer ? <span className="whitespace-nowrap text-xs font-semibold text-accent" dir="auto">{offerBadgeText(activeOffer, lang)}</span> : null}</div></div>
          {tasteProductBadges(product).length ? <div className="flex flex-wrap gap-2">{tasteProductBadges(product).map((label) => <MenuBadge key={label} tone="muted">{label}</MenuBadge>)}</div> : null}
          {product.allergens ? <p className="taste-allergen"><strong>{text(lang, "مسببات الحساسية:", "Allergens:")}</strong> {product.allergens}</p> : null}
          {variants.length ? <fieldset className="taste-option-group"><legend>{text(lang, "الحجم", "Size")}</legend>{variants.map((variant) => <label key={variant.id} className={cn("taste-option", variantId === variant.id && "is-selected")}><span><input type="radio" name={`taste-size-${product.id}`} checked={variantId === variant.id} onChange={() => setVariantId(variant.id)} />{text(lang, variant.nameAr, variant.nameEn)}</span><MenuPrice price={variant.price} currency={product.currency} lang={lang} /></label>)}</fieldset> : null}
          {groups.map((group) => <fieldset key={group.id} className="taste-option-group"><legend>{text(lang, group.nameAr, group.nameEn)} {group.isRequired ? "*" : ""}</legend><p>{text(lang, `اختر ${group.minSelect} إلى ${group.maxSelect}`, `Choose ${group.minSelect} to ${group.maxSelect}`)}</p>{(options?.options ?? []).filter((option) => option.groupId === group.id && option.isAvailable).map((option) => <label key={option.id} className="taste-option"><span><input type={group.maxSelect === 1 ? "radio" : "checkbox"} name={`taste-modifier-${product.id}-${group.id}`} checked={selected.includes(option.id)} onChange={() => toggle(group.id, option.id, group.maxSelect)} />{text(lang, option.nameAr, option.nameEn)}</span><span>{option.priceDelta === 0 ? "—" : `${option.priceDelta > 0 ? "+" : ""}${formatSar(option.priceDelta, lang)}`}</span></label>)}</fieldset>)}
          <label className="taste-item-note"><span>{text(lang, "ملاحظة للصنف (اختياري)", "Item note (optional)")}</span><textarea value={itemNote} maxLength={500} onChange={(event) => setItemNote(event.target.value)} placeholder={text(lang, "مثال: بدون بصل، الصوص على الجانب...", "Example: no onions, sauce on the side...")} rows={3} /></label>
          <div className="sticky bottom-0 -mx-4 -mb-4 grid gap-2 border-t border-line bg-[#fffdf8]/95 px-4 py-3 backdrop-blur">
          {error ? <p className="taste-error" role="alert">{error}</p> : null}
          <button type="button" disabled={submitting || !product.isAvailable} aria-disabled={optionsIncomplete || undefined} onClick={confirm} className={cn("taste-primary-button", optionsIncomplete && product.isAvailable && "opacity-45 saturate-50")}>{!product.isAvailable ? text(lang, "نفد / غير متاح", "Sold out") : text(lang, `أضف للطلب · ${formatSar(total, lang)}`, `Add to order · ${formatSar(total, lang)}`)}</button>
          </div>
        </div>
      </section>
    </div>
  );
}

function CartSheet({ lang, items, setItems, close, submit, error, submitting, preview = false }: { lang: Lang; items: CartItem[]; setItems: (items: CartItem[]) => void; close: () => void; submit: (customer: { name: string; phone: string; email: string; notes: string }) => void; error: string; submitting: boolean; preview?: boolean }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [notes, setNotes] = useState("");
  const total = cartTotalOf(items); const savings = cartSavings(items);
  const count = items.reduce((sum, item) => sum + item.quantity, 0);
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useModalAccessibility(true, close, dialogRef, closeRef);
  const change = (key: string, delta: number) => setItems(items.flatMap((item) => item.key !== key ? [item] : item.quantity + delta <= 0 ? [] : [{ ...item, quantity: Math.min(20, item.quantity + delta) }]));
  return (
    <div className="taste-dialog-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && close()}>
      <section ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="taste-cart-title" className="taste-cart">
        <header className="taste-dialog-header"><div><h2 id="taste-cart-title">{text(lang, "سلة الطلب", "Your order")}</h2><small>{count} {text(lang, "صنف", "items")}</small></div><button ref={closeRef} type="button" onClick={close} aria-label={text(lang, "إغلاق", "Close")}><X className="size-5" /></button></header>
        <div className="taste-cart-body">{items.map((item) => <article key={item.key} className="taste-cart-item"><MenuMedia src={item.product.imageUrl} alt={text(lang, item.product.nameAr, item.product.nameEn)} imageWidth={160} imageWidths={[96, 160]} sizes="64px" className="taste-cart-image" fallback={<DishPlaceholder name={text(lang, item.product.nameAr, item.product.nameEn)} />} /><div className="min-w-0 flex-1"><h3 className="line-clamp-2">{text(lang, item.product.nameAr, item.product.nameEn)}</h3>{cartOptionLabels(item.options, item.variantId, item.modifierOptionIds, lang).length ? <p className="text-xs leading-5 opacity-70" dir="auto">{cartOptionLabels(item.options, item.variantId, item.modifierOptionIds, lang).join(" · ")}</p> : null}{item.note ? <p className="text-xs leading-5 opacity-70">{text(lang, "ملاحظة:", "Note:")} {item.note}</p> : null}<MenuPrice price={cartLineTotal(item)} currency={item.product.currency} lang={lang} className="text-sm" />{cartLineSavings(item) > 0 ? <p className="text-xs font-medium text-success">{text(lang, "الثاني مجاناً", "Second free")} −{formatSar(cartLineSavings(item), lang)}</p> : null}</div><div className="taste-qty"><button type="button" onClick={() => change(item.key, -1)} aria-label={text(lang, "تقليل الكمية", "Decrease quantity")}><Minus className="size-3.5" /></button><span>{item.quantity}</span><button type="button" onClick={() => change(item.key, 1)} aria-label={text(lang, "زيادة الكمية", "Increase quantity")}><Plus className="size-3.5" /></button></div></article>)}
          {items.length ? <div className="taste-customer-fields"><label className="grid gap-1 text-sm">{text(lang, "الاسم", "Name")} *<input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" placeholder={text(lang, "الاسم", "Name")} /></label><label className="grid gap-1 text-sm">{text(lang, "رقم الجوال", "Phone")} *<input value={phone} onChange={(event) => setPhone(event.target.value)} inputMode="tel" autoComplete="tel" dir="ltr" placeholder={text(lang, "رقم الجوال", "Phone")} /></label><label className="grid gap-1 text-sm">{text(lang, "البريد الإلكتروني (اختياري)", "Email (optional)")}<input value={email} onChange={(event) => setEmail(event.target.value)} type="email" autoComplete="email" dir="ltr" placeholder={text(lang, "البريد الإلكتروني", "Email")} /></label><label className="grid gap-1 text-sm">{text(lang, "ملاحظات على الطلب", "Order notes")}<textarea value={notes} onChange={(event) => setNotes(event.target.value)} placeholder={text(lang, "ملاحظات على الطلب", "Order notes")} /></label>{error ? <p className="taste-error" role="alert">{error}</p> : null}</div> : <div className="taste-empty-cart">{text(lang, "السلة فارغة", "Your cart is empty")}</div>}</div>
        {items.length ? <footer className="taste-cart-footer">{savings > 0 ? <div className="text-sm font-medium text-success"><span>{text(lang, "الثاني مجاناً — وفّرت", "Second free — you saved")}</span><strong>−{formatSar(savings, lang)}</strong></div> : null}<div><span>{text(lang, "الإجمالي", "Total")}</span><strong>{formatSar(total, lang)}</strong></div>{preview ? <p className="text-xs opacity-70">{previewOrderNote(lang)}</p> : null}<button type="button" disabled={preview || submitting || name.trim().length < 2 || phone.trim().length < 8} onClick={() => submit({ name, phone, email, notes })} className="taste-primary-button">{submitting ? text(lang, "جاري الإرسال…", "Submitting…") : text(lang, "تأكيد الطلب", "Submit order")}</button></footer> : null}
      </section>
    </div>
  );
}

export function TasteTemplate({ menu, preview = false }: Props) {
  const { lang } = useLang();
  const { tenant, branch, branches, hours, categories, products, experimentVariant } = menu;
  const [query, setQuery] = useState("");
  const [categoryId, setCategoryId] = useState("all");
  const searchTrackedRef = useRef(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [orderError, setOrderError] = useState("");
  const [success, setSuccess] = useState<{ id: string; number: number } | null>(null);
  const visible = products;
  const selected = visible.find((product) => product.id === selectedId && (preview || product.isAvailable));
  const activeOfferProductIds = getActiveOfferProductIds(visible.map((product) => product.id), menu.productOffers);
  const hasActiveOffers = activeOfferProductIds.size > 0;
  const filtered = useMemo(() => {
    return visible.filter((product) => (categoryId === "all" || (categoryId === OFFERS_FILTER_ID ? activeOfferProductIds.has(product.id) : product.categoryId === categoryId)) && menuSearchMatches(query, [product.nameAr, product.nameEn, product.descriptionAr, product.descriptionEn, ...product.tags, ...product.dietaryLabels]));
  }, [visible, query, categoryId, activeOfferProductIds]);
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);
  const cartTotal = cartTotalOf(cart);
  const featured = getFeaturedProducts(visible);
  const englishAvailable = Boolean(tenant.nameEn || tenant.taglineEn || products.some((product) => product.nameEn));
  const groupedCategories = categories.filter((category) => category.isActive).sort((a, b) => a.sortOrder - b.sortOrder);
  const featuredIds = new Set(featured.map((product) => product.id));
  const duplicateBestSellerCategoryIds = new Set(
    groupedCategories
      .filter((category) => isDuplicateBestSellerSection(category, visible.filter((product) => product.categoryId === category.id), featuredIds))
      .map((category) => category.id),
  );
  const displayProducts = categoryId === "all" && !query
    ? filtered.filter((product) => !(product.categoryId && duplicateBestSellerCategoryIds.has(product.categoryId)))
    : filtered;
  useEffect(() => {
    if (!preview) void recordPublicEvent({ data: { slug: tenant.slug, branchSlug: branch.slug, eventType: new URLSearchParams(window.location.search).get("src") === "qr" ? "qr_scan" : "visit", lang } });
  }, [tenant.slug, branch.slug, lang, preview]);
  useEffect(() => {
    if (preview || searchTrackedRef.current || !query.trim()) return;
    searchTrackedRef.current = true;
    void recordPublicEvent({ data: { slug: tenant.slug, branchSlug: branch.slug, eventType: "search", lang } });
  }, [branch.slug, lang, preview, query, tenant.slug]);
  const openProduct = useCallback((product: Product) => {
    setSelectedId(product.id);
    if (!preview) void recordPublicEvent({ data: { slug: tenant.slug, branchSlug: branch.slug, productId: product.id, eventType: "product_view", lang } });
  }, [branch.slug, lang, preview, tenant.slug]);
  useEffect(() => listenForPublicMenuProductDetails((productId) => {
    const product = visible.find((item) => item.id === productId);
    if (product) openProduct(product);
  }), [openProduct, visible]);
  const trackCategory = (nextCategoryId: string) => {
    setCategoryId(nextCategoryId);
    if (!preview && nextCategoryId !== "all" && nextCategoryId !== OFFERS_FILTER_ID) {
      void recordPublicEvent({ data: { slug: tenant.slug, branchSlug: branch.slug, categoryId: nextCategoryId, eventType: "category_view", lang } });
    }
  };

  const add = (item: CartItem) => {
    setCart((current) => {
      const existing = current.find((entry) => entry.key === item.key);
      return existing ? current.map((entry) => entry.key === item.key ? { ...entry, quantity: Math.min(20, entry.quantity + 1) } : entry) : [...current, item];
    });
    if (!preview) {
      void recordPublicEvent({ data: { slug: tenant.slug, branchSlug: branch.slug, productId: item.product.id, eventType: "add_to_cart", lang } });
    }
  };
  const addSimpleProduct = (product: Product) => {
    if (getQuickAddDecision(product, menu.productOptions?.[product.id]) !== "eligible") return;
    const offer = menu.productOffers?.[product.id];
    const active = offer && isOfferCurrentlyActive(offer);
    const unitPrice = active ? calculateOffer(product.price, 0, 1, offer).discountedBaseUnitPrice : product.price;
    add({ key: quickAddKey(product.id), product, options: { variants: [], groups: [], options: [] }, variantId: "", modifierOptionIds: [], note: "", unitPrice, bogoBaseUnitPrice: active && offer?.offerType === "bogo" ? product.price : undefined, quantity: 1 });
  };
  const submit = async (customer: { name: string; phone: string; email: string; notes: string }) => {
    if (preview) return;
    setSubmitting(true); setOrderError("");
    const result = await submitPublicOrder({ data: { slug: tenant.slug, branchSlug: branch.slug, source: new URLSearchParams(window.location.search).get("table") || new URLSearchParams(window.location.search).get("src") === "qr" ? "qr" : "web", tableQrToken: new URLSearchParams(window.location.search).get("table") || undefined, customerName: customer.name, customerPhone: customer.phone, customerEmail: customer.email, notes: customer.notes, items: cart.map((item) => ({ productId: item.product.id, quantity: item.quantity, selected: { variantId: item.variantId || null, modifierOptionIds: item.modifierOptionIds, note: item.note || undefined } })) } });
    setSubmitting(false);
    if (!result.ok) { setOrderError(result.error); return; }
    setCart([]); setCartOpen(false); setSuccess({ id: result.data.orderId, number: result.data.orderNumber });
  };
  const dayHours = [...hours].sort((a, b) => a.weekday - b.weekday);
  const status = openStatus(hours, lang);
  return (
    <div data-menu-surface className="taste-page" dir={lang === "ar" ? "rtl" : "ltr"}>
      <nav className="taste-nav" aria-label={text(lang, "التنقل", "Navigation")}>
        <button type="button" className="taste-brand" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} aria-label={text(lang, "العودة إلى الأعلى", "Back to top")}><span className="taste-brand-icon"><ShoppingBag className="size-5" /></span><span>{text(lang, tenant.nameAr, tenant.nameEn)}</span></button>
        <div className="taste-nav-actions"><LangToggle disabled={!englishAvailable} />{!preview ? <ShareMenuButton lang={lang} variant="icon" restaurantName={text(lang, tenant.nameAr, tenant.nameEn)} branchName={text(lang, branch.nameAr, branch.nameEn)} /> : null}<button type="button" onClick={() => document.getElementById("taste-search")?.focus()} aria-label={text(lang, "بحث", "Search")}><Search className="size-5" /></button><button type="button" className="taste-nav-cart" onClick={() => setCartOpen(true)} aria-label={text(lang, "فتح السلة", "Open cart")}><ShoppingBag className="size-5" /><span>{cartCount}</span></button></div>
      </nav>

      <header className="taste-hero">
        <MenuMedia src={tenant.coverUrl} alt={text(lang, tenant.nameAr, tenant.nameEn)} imageWidth={1600} imageWidths={[640, 960, 1280, 1600]} sizes="100vw" className="taste-hero-image" eager fallback={text(lang, "صورة المطعم", "Restaurant cover")} />
        <div className="taste-hero-overlay" />
        <div className="taste-hero-content">
          <div className="taste-hero-copy"><div className="taste-hero-logo-wrap">{tenant.logoUrl ? <MenuMedia src={tenant.logoUrl} alt={text(lang, tenant.nameAr, tenant.nameEn)} imageWidth={240} imageWidths={[96, 160, 240]} sizes="96px" className="taste-hero-logo" eager fallback={tenant.nameAr.slice(0, 1)} /> : null}</div>{tenant.city ? <span className="taste-eyebrow">{tenant.city}</span> : null}<h1>{text(lang, tenant.nameAr, tenant.nameEn)}</h1>{tenant.taglineAr || tenant.taglineEn ? <p>{text(lang, tenant.taglineAr, tenant.taglineEn)}</p> : null}<button type="button" onClick={() => document.getElementById("taste-menu")?.scrollIntoView({ behavior: "smooth", block: "start" })} className="taste-hero-button">{text(lang, "اطلب الآن", "Order now")}</button></div>
          <div className="taste-hero-meta">{branch.nameAr || branch.nameEn ? <span><MapPin className="size-4" />{text(lang, branch.nameAr, branch.nameEn)}</span> : null}{status ? <span><Clock3 className="size-4" />{status.label}</span> : null}</div>
        </div>
      </header>

      <section className="taste-category-rail" aria-label={text(lang, "تصنيفات المنيو", "Menu categories")}>
        <div className="taste-category-inner"><label className="taste-search"><Search className="size-5" /><input id="taste-search" value={query} onChange={(event) => setQuery(event.target.value)} type="search" placeholder={text(lang, "ابحث عن صنف أو مكوّن...", "Search menu...")} aria-label={text(lang, "البحث في المنيو", "Search menu")} />{query ? <button type="button" onClick={() => setQuery("")} aria-label={text(lang, "مسح البحث", "Clear search")} className="taste-search-clear"><X className="size-4" aria-hidden="true" /></button> : null}</label>{query ? <p className="text-xs" aria-live="polite">{lang === "ar" ? arabicCount(filtered.length, { one: "نتيجة واحدة", two: "نتيجتان", few: "نتائج", many: "نتيجة" }) : `${filtered.length} results`}</p> : null}<div className="taste-category-scroll menu-scroll-fade">{hasActiveOffers ? <PublicOffersFilter lang={lang} selected={categoryId === OFFERS_FILTER_ID} onClick={() => trackCategory(OFFERS_FILTER_ID)} className="taste-offers-filter" /> : null}<button type="button" className={cn("taste-category", categoryId === "all" && "is-active")} aria-pressed={categoryId === "all"} onClick={() => trackCategory("all")}>{text(lang, "الكل", "All")}</button>{groupedCategories.map((category) => <button type="button" key={category.id} className={cn("taste-category", categoryId === category.id && "is-active")} aria-pressed={categoryId === category.id} onClick={() => trackCategory(category.id)}>{text(lang, category.nameAr, category.nameEn)}</button>)}</div></div>
      </section>

      <main id="taste-menu" className="taste-main">
        {featured.length && categoryId === "all" && !query ? <section className="taste-section taste-featured"><div className="taste-section-heading"><div><span>{text(lang, "أطباق تستحق التجربة", "Worth trying")}</span><h2>{text(lang, "اختياراتنا", "Our picks")}</h2></div></div><div className="taste-featured-grid">{featured.map((product) => <button type="button" key={product.id} disabled={!product.isAvailable && !preview} aria-label={!product.isAvailable ? `${text(lang, product.nameAr, product.nameEn)} — ${text(lang, "نفد / غير متاح حالياً", "Sold out / currently unavailable")}` : undefined} className={cn("taste-featured-card relative", !product.isAvailable && "opacity-60")} onClick={() => openProduct(product)}><MenuMedia src={product.imageUrl} alt={text(lang, product.nameAr, product.nameEn)} imageWidth={960} imageWidths={[320, 480, 640, 960]} sizes="(min-width: 768px) 30vw, 86vw" className="taste-featured-image" fallback={<DishPlaceholder name={text(lang, product.nameAr, product.nameEn)} />} /><ProductBadges lang={lang} offer={menu.productOffers?.[product.id]} soldOut={!product.isAvailable} labels={[...product.tags, ...product.dietaryLabels]} /><div><h3 className="line-clamp-2">{text(lang, product.nameAr, product.nameEn)}</h3><p className="line-clamp-2">{text(lang, product.descriptionAr, product.descriptionEn)}</p>{(() => { const offer = menu.productOffers?.[product.id]; const active = offer && isOfferCurrentlyActive(offer); const pricing = active ? calculateOffer(product.price, 0, 1, offer) : null; return <div className="flex flex-wrap items-center gap-2">{pricing && offer?.offerType !== "bogo" && pricing.discountedBaseUnitPrice < product.price ? <del className="text-sm line-through decoration-2 opacity-80" data-public-offer-original>{formatSar(product.price, lang)}</del> : null}<MenuPrice price={active && offer?.offerType === "bogo" ? product.price : pricing?.discountedBaseUnitPrice ?? product.price} currency={product.currency} lang={lang} /></div>; })()}</div></button>)}</div></section> : null}

        <section className="taste-section"><div className="taste-section-heading"><div><span>{text(lang, "قائمة الطعام", "Menu")}</span><h2>{categoryId === "all" ? text(lang, "اكتشف القائمة", "Explore the menu") : categoryId === OFFERS_FILTER_ID ? text(lang, "العروض", "Offers") : text(lang, groupedCategories.find((c) => c.id === categoryId)?.nameAr ?? "", groupedCategories.find((c) => c.id === categoryId)?.nameEn ?? "") || text(lang, "اكتشف القائمة", "Explore the menu")}</h2></div><p>{displayProducts.length} {text(lang, "صنف", "items")}</p></div><div className="taste-product-list">{displayProducts.length ? displayProducts.map((product) => <article key={product.id} className="taste-product relative"><button type="button" disabled={!product.isAvailable && !preview} className={cn("taste-product-main", !product.isAvailable && "opacity-60")} onClick={() => openProduct(product)} aria-label={!product.isAvailable ? `${text(lang, product.nameAr, product.nameEn)} — ${text(lang, "نفد / غير متاح حالياً", "Sold out / currently unavailable")}` : undefined}><span className="taste-product-media"><MenuMedia src={product.imageUrl} alt={text(lang, product.nameAr, product.nameEn)} imageWidth={448} imageWidths={[192, 320, 448]} sizes="(min-width: 768px) 16rem, 40vw" className="taste-product-image" fallback={<DishPlaceholder name={text(lang, product.nameAr, product.nameEn)} />} /><ProductBadges lang={lang} offer={menu.productOffers?.[product.id]} soldOut={!product.isAvailable} labels={[...product.tags, ...product.dietaryLabels]} /></span><div className="taste-product-copy"><div className="taste-product-title"><h3 className="line-clamp-2">{text(lang, product.nameAr, product.nameEn)}</h3></div><p className="line-clamp-2">{text(lang, product.descriptionAr, product.descriptionEn)}</p><div className="taste-product-price">{(() => { const offer = menu.productOffers?.[product.id]; const active = offer && isOfferCurrentlyActive(offer); const pricing = active ? calculateOffer(product.price, 0, 1, offer) : null; return active ? <span className="flex flex-wrap items-center gap-2"><MenuPrice price={offer.offerType === "bogo" ? product.price : pricing!.discountedBaseUnitPrice} currency={product.currency} lang={lang} />{offer.offerType !== "bogo" && pricing!.discountedBaseUnitPrice < product.price ? <del className="text-sm opacity-80 decoration-2 px-1" data-public-offer-original><MenuPrice price={product.price} currency={product.currency} lang={lang} /></del> : null}</span> : <MenuPrice price={product.price} currency={product.currency} lang={lang} />; })()}</div>{tasteProductBadges(product).length ? <div className="taste-product-tags">{tasteProductBadges(product).map((label) => <MenuBadge key={label} tone="muted">{label}</MenuBadge>)}</div> : null}</div></button>{getQuickAddDecision(product, menu.productOptions?.[product.id]) === "eligible" ? <button type="button" onClick={(event) => { event.stopPropagation(); addSimpleProduct(product); }} aria-label={text(lang, `إضافة ${product.nameAr || product.nameEn} للسلة`, `Add ${product.nameEn || product.nameAr} to cart`)} title={text(lang, "إضافة للسلة", "Add to cart")} className="absolute left-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-[#344331] shadow-md ring-1 ring-black/5 backdrop-blur transition hover:scale-105 active:scale-95"><Plus className="size-5" /></button> : null}</article>) : <div className="taste-empty-state"><Search className="size-8" /><h3>{text(lang, "لم نجد ما تبحث عنه", "Nothing found")}</h3><p>{text(lang, "جرّب كلمة أخرى أو اختر تصنيفًا مختلفًا.", "Try another search or category.")}</p>{query || categoryId !== "all" ? <button type="button" onClick={() => { setQuery(""); setCategoryId("all"); }} className="taste-offer-button">{text(lang, "مسح البحث والتصنيف", "Clear search and category")}</button> : null}</div>}</div></section>


        <section className="taste-info-grid">
          <article><Clock3 className="taste-info-icon" /><span>{text(lang, "المعلومات", "Information")}</span><h2>{text(lang, "ساعات العمل", "Opening hours")}</h2><div className="taste-hours">{dayHours.map((hour) => <div key={hour.weekday}><strong>{weekdayLabel(hour.weekday, lang)}</strong><span>{hour.isClosed ? text(lang, "مغلق", "Closed") : `${hour.opensAt ?? "—"} – ${hour.closesAt ?? "—"}`}</span></div>)}</div></article>
          <article><MapPin className="taste-info-icon" /><span>{text(lang, "الموقع", "Location")}</span><h2>{text(lang, "فروعنا", "Our branches")}</h2><div className="taste-branches">{branches.filter((item) => item.isActive).map((item) => <div key={item.id}><strong>{text(lang, item.nameAr, item.nameEn)}</strong><p>{text(lang, item.addressAr, item.addressEn)}</p>{item.mapsUrl ? <a href={item.mapsUrl} target="_blank" rel="noopener noreferrer">{text(lang, "فتح الخريطة", "Open map")}</a> : null}</div>)}</div></article>
          <article><Sparkles className="taste-info-icon" /><span>{text(lang, "هوية", "Experience")}</span><h2>{text(lang, "تفاصيل المطعم", "Restaurant details")}</h2><p>{text(lang, tenant.taglineAr, tenant.taglineEn)}</p><div className="taste-action-links"><PublicActionLinks tenant={tenant} branch={branch} lang={lang} preview={preview} experimentVariant={experimentVariant} /></div></article>
        </section>
      </main>

      <footer className="taste-footer"><div><strong>{text(lang, "تنبيه الحساسية", "Allergy notice")}</strong><p>{text(lang, "قد تحتوي أطباقنا على مسببات حساسية. يرجى سؤال فريق الخدمة عن المكونات قبل الطلب.", "Our dishes may contain allergens. Please ask the team about ingredients before ordering.")}</p></div></footer>

      {cartCount ? <div className="taste-floating-cart"><button type="button" onClick={() => setCartOpen(true)}><ShoppingBag className="size-5" /><span>{text(lang, "السلة", "Cart")} · {cartCount}</span><strong>{formatSar(cartTotal, lang)}</strong></button></div> : null}
      {selected ? <ProductSheet lang={lang} product={selected} options={menu.productOptions?.[selected.id]} offer={menu.productOffers?.[selected.id]} close={() => setSelectedId(null)} add={add} submitting={submitting} /> : null}
      {cartOpen ? <CartSheet lang={lang} items={cart} setItems={setCart} close={() => setCartOpen(false)} submit={submit} error={orderError} submitting={submitting} preview={preview} /> : null}
      {success ? <div className="taste-dialog-backdrop" role="presentation"><section role="dialog" aria-modal="true" className="taste-success"><Sparkles className="size-8" /><h2>{text(lang, "تم استلام طلبك", "Order received")}</h2><p>{text(lang, `رقم الطلب #${success.number}`, `Order #${success.number}`)}</p><OrderRatingPrompt orderId={success.id} lang={lang} /><div className="grid gap-2"><OrderReceiptButton orderId={success.id} className="w-full" /><button type="button" className="taste-primary-button" onClick={() => setSuccess(null)}>{text(lang, "حسنًا", "Done")}</button></div></section></div> : null}
    </div>
  );
}
