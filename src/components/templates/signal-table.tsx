import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Languages, MapPin, Minus, Plus, Search, ShoppingBag, X } from "lucide-react";
import { EmptyState } from "@/components/state-panel";
import { OrderReceiptButton } from "@/components/order-receipt";
import { OrderRatingPrompt } from "@/components/order-rating-prompt";
import { MenuBadge, MenuMedia, MenuPrice } from "@/components/menu";
import { PublicActionLinks } from "@/components/public-action-links";
import { ShareMenuButton } from "@/components/share-menu-button";
import { useLang } from "@/lib/lang";
import { getFeaturedProducts, isDuplicateBestSellerSection } from "@/lib/menu/presentation";
import { PublicOffersFilter } from "@/components/public-offer-filter";
import { recordPublicEvent } from "@/lib/menu/public";
import { submitPublicOrder } from "@/lib/menu/order-public";
import { getQuickAddDecision, quickAddKey } from "@/lib/menu/quick-add";
import { calculateOffer, getActiveOfferProductIds, isOfferCurrentlyActive, OFFERS_FILTER_ID } from "@/lib/menu/offers";
import { isPublicMenuLocaleAvailable } from "@/lib/menu/seo";
import type { Lang, Product, ProductOffer, ProductOptions, PublicMenu } from "@/lib/menu/types";
import { arabicCount, cn, formatSar, weekdayLabel } from "@/lib/utils";
import { listenForPublicMenuProductDetails } from "@/lib/menu/public-menu-events";
import { tenantAccentStyle } from "@/lib/theme/accent-contrast";
import { menuSearchMatches } from "@/lib/menu/search-normalize";
import { useModalAccessibility } from "@/components/use-modal-accessibility";
import { DishPlaceholder, ProductBadges } from "@/components/templates/menu-behavior";
import { cartLineSavings, cartLineTotal, cartOptionLabels, cartSavings, cartTotal as cartTotalOf, defaultRequiredSelections, marketingBadge, offerBadgeText, openStatus, previewOrderNote } from "@/components/templates/menu-behavior-logic";

const text = (lang: Lang, ar: string, en: string) => lang === "ar" ? ar || en : en || ar;
type CartItem = { key: string; product: Product; options: ProductOptions; variantId: string; modifierOptionIds: string[]; unitPrice: number; bogoBaseUnitPrice?: number; quantity: number };
type Props = { menu: PublicMenu; preview?: boolean };

function SignalPrice({ lang, product, offer, className }: { lang: Lang; product: Product; offer?: ProductOffer; className?: string }) {
  const active = offer && isOfferCurrentlyActive(offer) ? offer : null;
  if (!active) return <MenuPrice price={product.price} currency={product.currency} lang={lang} className={className} />;
  const pricing = calculateOffer(product.price, 0, 1, active);
  return (
    <span className="flex flex-wrap items-center gap-2">
      <MenuPrice price={active.offerType === "bogo" ? product.price : pricing.discountedBaseUnitPrice} currency={product.currency} lang={lang} className={className} />
      {active.offerType !== "bogo" && pricing.discountedBaseUnitPrice < product.price ? <del className="text-xs opacity-60"><MenuPrice price={product.price} currency={product.currency} lang={lang} /></del> : null}
    </span>
  );
}

function SignalLanguageControl({ lang, englishAvailable }: { lang: Lang; englishAvailable: boolean }) {
  const nextLang = lang === "ar" ? "en" : "ar";
  const nextLabel = nextLang === "ar" ? "عربي" : "EN";
  const disabled = nextLang === "en" && !englishAvailable;

  const changeLang = () => {
    if (disabled || typeof window === "undefined") return;
    const nextUrl = new URL(window.location.href);
    if (nextLang === "en") nextUrl.searchParams.set("lang", "en");
    else nextUrl.searchParams.delete("lang");
    window.location.replace(nextUrl.toString());
  };

  return <button type="button" data-language-switcher="true" aria-label={nextLang === "ar" ? "التبديل إلى العربية" : "Switch to English"} aria-disabled={disabled} disabled={disabled} title={disabled ? (lang === "ar" ? "النسخة الإنجليزية غير متاحة لهذا المطعم" : "English content is not available for this menu") : undefined} className="signal-topbar-lang menu-lang-toggle inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full border border-line bg-paper px-2.5 text-xs font-semibold" onClick={changeLang}><Languages className="size-4 shrink-0" aria-hidden="true" /><span dir="ltr">{nextLabel}</span></button>;
}

function ProductDialog({ lang, product, options, offer, close, add, submitting }: { lang: Lang; product: Product; options?: ProductOptions; offer?: ProductOffer; close: () => void; add: (item: CartItem) => void; submitting: boolean }) {
  const variants = options?.variants.filter((v) => v.isAvailable) ?? [];
  const groups = options?.groups.filter((g) => g.isActive) ?? [];
  const [variantId, setVariantId] = useState(variants[0]?.id ?? ""); const [selected, setSelected] = useState<string[]>(() => defaultRequiredSelections(options)); const [error, setError] = useState("");
  useEffect(() => { setError(""); }, [selected]);
  const basePrice = variants.find((v) => v.id === variantId)?.price ?? product.price; const optionTotal = (options?.options ?? []).filter((o) => selected.includes(o.id)).reduce((sum, o) => sum + o.priceDelta, 0); const activeOffer = offer && isOfferCurrentlyActive(offer) ? offer : null; const pricing = activeOffer ? calculateOffer(basePrice, optionTotal, 1, activeOffer) : null; const total = pricing ? pricing.discountedBaseUnitPrice + optionTotal : basePrice + optionTotal;
  const dialogRef = useRef<HTMLElement>(null); const closeRef = useRef<HTMLButtonElement>(null);
  useModalAccessibility(true, close, dialogRef, closeRef);
  const toggle = (groupId: string, optionId: string, max: number) => setSelected((current) => { if (current.includes(optionId)) return current.filter((id) => id !== optionId); const count = current.filter((id) => (options?.options ?? []).some((o) => o.id === id && o.groupId === groupId)).length; return count >= max ? current : [...current, optionId]; });
  const optionsIncomplete = groups.some((group) => { const count = selected.filter((id) => (options?.options ?? []).some((o) => o.id === id && o.groupId === group.id)).length; return count < group.minSelect || count > group.maxSelect; });
  const confirm = () => { for (const group of groups) { const count = selected.filter((id) => (options?.options ?? []).some((o) => o.id === id && o.groupId === group.id)).length; if (count < group.minSelect || count > group.maxSelect) { setError(text(lang, `أكمل اختيار «${group.nameAr}»`, `Complete “${group.nameEn || group.nameAr}”`)); return; } } add({ key: `${product.id}:${variantId}:${[...selected].sort().join(",")}`, product, options: options ?? { variants: [], groups: [], options: [] }, variantId, modifierOptionIds: [...selected].sort(), unitPrice: total, bogoBaseUnitPrice: activeOffer?.offerType === "bogo" ? basePrice : undefined, quantity: 1 }); close(); };
  return <div className="fixed inset-0 z-[60] grid items-end bg-black/55 p-0 sm:items-center sm:p-5" onMouseDown={(e) => e.target === e.currentTarget && close()} role="presentation"><section ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="signal-product-title" className="signal-dialog max-h-[94dvh] w-full overflow-y-auto bg-paper shadow-2xl sm:mx-auto sm:max-w-xl"><div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-paper/95 px-5 py-4 backdrop-blur"><span className="text-xs font-semibold uppercase tracking-[0.16em]">{text(lang, "تفاصيل الطبق", "Dish details")}</span><button ref={closeRef} type="button" onClick={close} aria-label={text(lang, "إغلاق", "Close")} className="grid size-11 place-items-center rounded-full border border-line hover:bg-sand focus-visible:outline-2"><X className="size-5" /></button></div><div className="grid gap-5 p-5"><MenuMedia src={product.imageUrl} alt={text(lang, product.nameAr, product.nameEn)} className="aspect-[4/3] w-full rounded-xl" eager fallback={<DishPlaceholder name={text(lang, product.nameAr, product.nameEn)} />} /><div className="grid gap-2"><h2 id="signal-product-title" className="font-display text-2xl font-semibold tracking-tight">{text(lang, product.nameAr, product.nameEn)}</h2>{pricing && activeOffer?.offerType !== "bogo" ? <del className="text-xs opacity-60"><MenuPrice price={basePrice + optionTotal} currency={product.currency} lang={lang} /></del> : null}<MenuPrice price={activeOffer?.offerType === "bogo" ? basePrice + optionTotal : total} currency={product.currency} lang={lang} className="text-lg" />{activeOffer ? <span className="text-xs font-semibold text-accent" dir="auto">{offerBadgeText(activeOffer, lang)}</span> : null}{product.descriptionAr || product.descriptionEn ? <p className="max-w-prose text-sm leading-6 text-ink-soft">{text(lang, product.descriptionAr, product.descriptionEn)}</p> : null}</div>{product.dietaryLabels.length ? <div className="flex flex-wrap gap-2">{product.dietaryLabels.map((x) => <MenuBadge key={x} tone="muted">{x}</MenuBadge>)}</div> : null}{product.allergens ? <p className="rounded-xl bg-sand p-4 text-xs leading-5"><strong>{text(lang, "مسببات الحساسية:", "Allergens:")}</strong> {product.allergens}</p> : null}{variants.length ? <fieldset className="grid gap-2 border-t border-line pt-5"><legend className="text-sm font-semibold">{text(lang, "الحجم", "Size")}</legend>{variants.map((v) => <label key={v.id} className={cn("flex min-h-11 cursor-pointer items-center justify-between rounded-lg border p-3", variantId === v.id && "border-ink bg-sand")}><span className="flex items-center gap-2"><input type="radio" name={`signal-variant-${product.id}`} checked={variantId === v.id} onChange={() => setVariantId(v.id)} />{text(lang, v.nameAr, v.nameEn)}</span><MenuPrice price={v.price} currency={product.currency} lang={lang} /></label>)}</fieldset> : null}{groups.map((group) => { const items = (options?.options ?? []).filter((o) => o.groupId === group.id && o.isAvailable); return <fieldset key={group.id} className="grid gap-2 border-t border-line pt-5"><legend className="text-sm font-semibold">{text(lang, group.nameAr, group.nameEn)} {group.isRequired ? "*" : ""}</legend><p className="text-xs text-muted">{text(lang, `اختر ${group.minSelect} إلى ${group.maxSelect}`, `Choose ${group.minSelect} to ${group.maxSelect}`)}</p>{items.map((item) => <label key={item.id} className="flex min-h-11 cursor-pointer items-center justify-between rounded-lg border border-line p-3"><span className="flex items-center gap-2"><input type={group.maxSelect === 1 ? "radio" : "checkbox"} name={`signal-modifier-${product.id}-${group.id}`} checked={selected.includes(item.id)} onChange={() => toggle(group.id, item.id, group.maxSelect)} />{text(lang, item.nameAr, item.nameEn)}</span><span className="text-sm text-accent">{item.priceDelta === 0 ? "—" : `${item.priceDelta > 0 ? "+" : ""}${formatSar(item.priceDelta, lang)}`}</span></label>)}</fieldset>; })}<div className="sticky bottom-0 -mx-5 -mb-5 grid gap-2 border-t border-line bg-paper/95 px-5 py-3 backdrop-blur">{error ? <p role="alert" className="rounded-lg bg-bad/10 p-3 text-sm text-bad">{error}</p> : null}<button type="button" disabled={submitting || !product.isAvailable} aria-disabled={optionsIncomplete || undefined} onClick={confirm} className={cn("min-h-12 rounded-full bg-ink px-5 font-medium text-paper disabled:cursor-not-allowed disabled:bg-sand disabled:text-muted disabled:opacity-100", optionsIncomplete && product.isAvailable && "opacity-45 saturate-50")}>{!product.isAvailable ? text(lang, "نفد / غير متاح", "Sold out") : text(lang, `أضف للطلب · ${formatSar(total, lang)}`, `Add to order · ${formatSar(total, lang)}`)}</button></div></div></section></div>;
}

function CartDialog({ lang, items, setItems, close, submit, submitting, error, preview = false }: { lang: Lang; items: CartItem[]; setItems: (items: CartItem[]) => void; close: () => void; submit: (customer: { name: string; phone: string; email: string; notes: string }) => void; submitting: boolean; error: string; preview?: boolean }) {
  const [name, setName] = useState(""); const [phone, setPhone] = useState(""); const [email, setEmail] = useState(""); const [notes, setNotes] = useState(""); const total = cartTotalOf(items); const savings = cartSavings(items); const count = items.reduce((sum, item) => sum + item.quantity, 0);
  const dialogRef = useRef<HTMLElement>(null); const closeRef = useRef<HTMLButtonElement>(null);
  useModalAccessibility(true, close, dialogRef, closeRef);
  const changeQty = (key: string, delta: number) => setItems(items.flatMap((item) => item.key !== key ? [item] : item.quantity + delta <= 0 ? [] : [{ ...item, quantity: Math.min(20, item.quantity + delta) }]));
  return <div className="fixed inset-0 z-[60] bg-black/55" role="presentation" onMouseDown={(e) => e.target === e.currentTarget && close()}><section ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="signal-cart-title" className="signal-cart ms-auto flex h-full w-full max-w-lg flex-col bg-paper shadow-2xl"><header className="signal-dialog-header flex items-center justify-between border-b border-line px-5 py-4"><div><h2 id="signal-cart-title" className="font-display text-lg font-semibold">{text(lang, "طلبك", "Your order")}</h2><p className="text-xs text-muted">{count} {text(lang, "صنف", "items")}</p></div><button ref={closeRef} type="button" onClick={close} aria-label={text(lang, "إغلاق", "Close")} className="grid size-11 place-items-center rounded-full border border-line hover:bg-sand"><X className="size-5" /></button></header><div className="flex-1 space-y-3 overflow-y-auto p-5">{items.map((item) => <article key={item.key} className="grid grid-cols-[4.5rem_1fr_auto] gap-3 border-b border-line pb-3"><MenuMedia src={item.product.imageUrl} alt={text(lang, item.product.nameAr, item.product.nameEn)} className="size-[4.5rem] rounded-lg" fallback={<DishPlaceholder name={text(lang, item.product.nameAr, item.product.nameEn)} />} /><div className="min-w-0"><h3 className="line-clamp-2 break-words text-sm font-semibold">{text(lang, item.product.nameAr, item.product.nameEn)}</h3>{cartOptionLabels(item.options, item.variantId, item.modifierOptionIds, lang).length ? <p className="text-xs text-muted" dir="auto">{cartOptionLabels(item.options, item.variantId, item.modifierOptionIds, lang).join(" · ")}</p> : null}<p className="text-sm text-accent">{formatSar(cartLineTotal(item), lang)}{cartLineSavings(item) > 0 ? <span className="block text-xs font-medium text-success">{text(lang, "الثاني مجاناً", "Second free")} −{formatSar(cartLineSavings(item), lang)}</span> : null}</p></div><div className="flex items-center gap-1"><button type="button" onClick={() => changeQty(item.key, -1)} aria-label={text(lang, "تقليل الكمية", "Decrease quantity")} className="grid size-11 place-items-center rounded-full border border-line"><Minus className="size-3.5" /></button><span className="min-w-6 text-center text-sm">{item.quantity}</span><button type="button" onClick={() => changeQty(item.key, 1)} aria-label={text(lang, "زيادة الكمية", "Increase quantity")} className="grid size-11 place-items-center rounded-full border border-line"><Plus className="size-3.5" /></button></div></article>)}{items.length ? <div className="grid gap-3 border-t border-line pt-5"><label className="grid gap-1 text-sm">{text(lang, "الاسم", "Name")} *<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder={text(lang, "الاسم", "Name")} className="h-11 rounded-lg border border-line px-3 text-sm" /></label><label className="grid gap-1 text-sm">{text(lang, "رقم الجوال", "Phone")} *<input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" dir="ltr" placeholder={text(lang, "رقم الجوال", "Phone")} className="h-11 rounded-lg border border-line px-3 text-sm" /></label><label className="grid gap-1 text-sm">{text(lang, "البريد الإلكتروني (اختياري)", "Email (optional)")}<input value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="email" dir="ltr" placeholder={text(lang, "البريد الإلكتروني", "Email")} className="h-11 rounded-lg border border-line px-3 text-sm" /></label><label className="grid gap-1 text-sm">{text(lang, "ملاحظات", "Notes")}<textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={text(lang, "ملاحظات", "Notes")} className="min-h-24 rounded-lg border border-line p-3 text-sm" /></label>{error ? <p role="alert" className="rounded-lg bg-bad/10 p-3 text-sm text-bad">{error}</p> : null}</div> : <EmptyState title={text(lang, "السلة فارغة", "Your cart is empty")} />}</div>{items.length ? <footer className="border-t border-line p-5">{savings > 0 ? <div className="mb-1 flex items-center justify-between text-sm font-medium text-success"><span>{text(lang, "الثاني مجاناً — وفّرت", "Second free — you saved")}</span><span className="tabular">−{formatSar(savings, lang)}</span></div> : null}<div className="mb-3 flex items-end justify-between"><span className="text-sm text-muted">{text(lang, "الإجمالي", "Total")}</span><strong className="font-display text-xl text-accent">{formatSar(total, lang)}</strong></div>{preview ? <p id="signal-cart-hint" className="mb-2 text-xs text-muted">{previewOrderNote(lang)}</p> : name.trim().length < 2 || phone.trim().length < 8 ? <p id="signal-cart-hint" className="mb-2 text-xs text-muted">{text(lang, "أدخل الاسم ورقم الجوال لتفعيل تأكيد الطلب.", "Enter your name and phone to enable order confirmation.")}</p> : null}<button type="button" disabled={preview || submitting || name.trim().length < 2 || phone.trim().length < 8} aria-describedby={preview || name.trim().length < 2 || phone.trim().length < 8 ? "signal-cart-hint" : undefined} onClick={() => submit({ name, phone, email, notes })} className="h-12 w-full rounded-full bg-ink font-medium text-paper disabled:bg-sand disabled:text-muted disabled:opacity-100">{submitting ? text(lang, "جاري الإرسال…", "Submitting…") : text(lang, "تأكيد الطلب", "Submit order")}</button></footer> : null}</section></div>;
}

export function SignalTableTemplate({ menu, preview = false }: Props) {
  const { lang } = useLang(); const { tenant, branch, branches, hours, categories, products, experimentVariant } = menu;
  const [query, setQuery] = useState(""); const [categoryId, setCategoryId] = useState("all"); const [selectedId, setSelectedId] = useState<string | null>(null); const [cart, setCart] = useState<CartItem[]>([]); const [cartOpen, setCartOpen] = useState(false); const [submitting, setSubmitting] = useState(false); const [error, setError] = useState(""); const [success, setSuccess] = useState<{ id: string; number: number; total: number } | null>(null); const searchTrackedRef = useRef(false);
  const visible = products; const selected = visible.find((p) => p.id === selectedId && (preview || p.isAvailable)); const featured = getFeaturedProducts(visible);
  const activeOfferProductIds = getActiveOfferProductIds(visible.map((p) => p.id), menu.productOffers);
  const hasActiveOffers = activeOfferProductIds.size > 0;
  const filtered = useMemo(() => visible.filter((p) => (categoryId === "all" || (categoryId === OFFERS_FILTER_ID ? activeOfferProductIds.has(p.id) : p.categoryId === categoryId)) && menuSearchMatches(query, [p.nameAr, p.nameEn, p.descriptionAr, p.descriptionEn, ...p.tags, ...p.dietaryLabels])), [visible, query, categoryId, activeOfferProductIds]);
  const status = openStatus(hours, lang);
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0); const cartTotal = cartTotalOf(cart); const englishAvailable = isPublicMenuLocaleAvailable(menu, "en");
  useEffect(() => { if (!preview) void recordPublicEvent({ data: { slug: tenant.slug, branchSlug: branch.slug, eventType: new URLSearchParams(window.location.search).get("src") === "qr" ? "qr_scan" : "visit", lang } }); }, [tenant.slug, branch.slug, lang, preview]);
  useEffect(() => {
    if (preview || searchTrackedRef.current || !query.trim()) return;
    searchTrackedRef.current = true;
    void recordPublicEvent({ data: { slug: tenant.slug, branchSlug: branch.slug, eventType: "search", lang } });
  }, [branch.slug, lang, preview, query, tenant.slug]);
  const selectProduct = useCallback((product: Product) => { setSelectedId(product.id); if (!preview) void recordPublicEvent({ data: { slug: tenant.slug, branchSlug: branch.slug, productId: product.id, eventType: "product_view", lang } }); }, [branch.slug, lang, preview, tenant.slug]);
  useEffect(() => listenForPublicMenuProductDetails((productId) => { const product = visible.find((p) => p.id === productId); if (product) selectProduct(product); }), [selectProduct, visible]);
  const trackCategory = (nextCategoryId: string) => {
    setCategoryId(nextCategoryId);
    if (!preview && nextCategoryId !== "all" && nextCategoryId !== OFFERS_FILTER_ID) {
      void recordPublicEvent({ data: { slug: tenant.slug, branchSlug: branch.slug, categoryId: nextCategoryId, eventType: "category_view", lang } });
    }
  };
  const addToCart = (item: CartItem) => {
    setCart((current) => { const existing = current.find((x) => x.key === item.key); return existing ? current.map((x) => x.key === item.key ? { ...x, quantity: Math.min(20, x.quantity + 1) } : x) : [...current, item]; });
    if (!preview) {
      void recordPublicEvent({ data: { slug: tenant.slug, branchSlug: branch.slug, productId: item.product.id, eventType: "add_to_cart", lang } });
    }
  };
  const addSimpleProduct = (product: Product) => { if (getQuickAddDecision(product, menu.productOptions?.[product.id]) !== "eligible") return; const offer = menu.productOffers?.[product.id]; const unitPrice = offer && isOfferCurrentlyActive(offer) ? calculateOffer(product.price, 0, 1, offer).discountedBaseUnitPrice : product.price; addToCart({ key: quickAddKey(product.id), product, options: menu.productOptions?.[product.id] ?? { variants: [], groups: [], options: [] }, variantId: "", modifierOptionIds: [], unitPrice, bogoBaseUnitPrice: offer && isOfferCurrentlyActive(offer) && offer.offerType === "bogo" ? product.price : undefined, quantity: 1 }); };
  const submit = async (customer: { name: string; phone: string; email: string; notes: string }) => { if (preview) return; setSubmitting(true); setError(""); const result = await submitPublicOrder({ data: { slug: tenant.slug, branchSlug: branch.slug, source: new URLSearchParams(window.location.search).get("table") || new URLSearchParams(window.location.search).get("src") === "qr" ? "qr" : "web", tableQrToken: new URLSearchParams(window.location.search).get("table") || undefined, customerName: customer.name, customerPhone: customer.phone, customerEmail: customer.email, notes: customer.notes, items: cart.map((item) => ({ productId: item.product.id, quantity: item.quantity, selected: { variantId: item.variantId || null, modifierOptionIds: item.modifierOptionIds } })) } }); setSubmitting(false); if (!result.ok) { setError(result.error); return; } setCart([]); setCartOpen(false); setSuccess({ id: result.data.orderId, number: result.data.orderNumber, total: result.data.total }); };
  return <div data-menu-surface className="menu-public-shell min-h-dvh bg-paper text-ink" data-signal-root="true" style={{ ...tenantAccentStyle(tenant.accentColor), "--menu-ink": tenant.primaryColor } as React.CSSProperties}>
    <div className="signal-topbar">
      <div className="signal-topbar-inner">
        <div className="signal-topbar-actions">
          <SignalLanguageControl lang={lang} englishAvailable={englishAvailable} />
          {!preview ? <ShareMenuButton lang={lang} variant="icon" className="signal-icon-button" restaurantName={text(lang, tenant.nameAr, tenant.nameEn)} branchName={text(lang, branch.nameAr, branch.nameEn)} /> : null}
          <button
              type="button"
              className="signal-topbar-cart"
              onClick={() => setCartOpen(true)}
              aria-label={text(lang, "فتح السلة", "Open cart")}
            >
              <ShoppingBag className="size-4" aria-hidden="true" />
              <span className="signal-topbar-cart-count">{cartCount}</span>
              </button>
        </div>
      </div>
    </div>
    {preview ? <div className="signal-preview-banner">{text(lang, "معاينة القالب — هذه ليست النسخة المنشورة", "Template preview — this is not the published version")}</div> : null}
    <header className="signal-hero" data-signal-layer="signature">
      <div className="signal-hero-copy">
        {tenant.city ? <div className="signal-kicker"><span>{tenant.city}</span></div> : null}
        <div className="signal-brand-row">
          <MenuMedia src={tenant.logoUrl} alt="" eager fallback={tenant.nameAr.slice(0, 1)} className="signal-brand-logo" />
          <div className="min-w-0">
            <p className="signal-branch">{text(lang, branch.nameAr, branch.nameEn)}</p>
            <h1>{text(lang, tenant.nameAr, tenant.nameEn)}</h1>
            {tenant.taglineAr || tenant.taglineEn ? <p className="signal-tagline">{text(lang, tenant.taglineAr, tenant.taglineEn)}</p> : null}
          </div>
        </div>
        <div className="signal-hero-meta">{status ? <span>{status.label}</span> : null}{branch.addressAr || branch.addressEn ? <span>{text(lang, branch.addressAr, branch.addressEn)}</span> : null}</div>
      </div>
      <div className="signal-hero-media">
        {tenant.coverUrl ? (
          <MenuMedia src={tenant.coverUrl} alt="" className="signal-cover" eager fallback={tenant.nameAr.slice(0, 1)} />
        ) : (
          <div className="signal-identity-fallback" aria-hidden="true">{tenant.nameAr.slice(0, 1)}</div>
        )}
      </div>
    </header>
    <div className="signal-actions-wrap"><PublicActionLinks compact tenant={tenant} branch={branch} lang={lang} preview={preview} experimentVariant={experimentVariant} /></div>
    {branches.length > 1 ? <nav aria-label={text(lang, "الفروع", "Branches")} className="signal-branches"><div className="menu-scroll-fade">{branches.map((item) => <a key={item.id} href={`/m/${tenant.slug}/${item.slug}`} className={cn("signal-branch-link", item.id === branch.id && "is-active")}>{text(lang, item.nameAr, item.nameEn)}</a>)}</div></nav> : null}
    <div className="signal-search" data-signal-layer="navigation"><div className="signal-search-inner"><label className="relative block flex-1"><Search className="pointer-events-none absolute top-1/2 size-4 -translate-y-1/2 start-3 text-muted" /><input id="signal-search-input" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={text(lang, "البحث في المنيو", "Search menu")} placeholder={text(lang, "ابحث عن طبق أو مكوّن", "Search dishes or ingredients")} className="h-11 w-full rounded-full border border-line bg-paper pe-11 ps-10 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink" />{query ? <button type="button" onClick={() => setQuery("")} aria-label={text(lang, "مسح البحث", "Clear search")} className="absolute top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full text-muted end-0"><X className="size-4" aria-hidden="true" /></button> : null}</label>{query ? <p className="text-xs text-muted" aria-live="polite">{lang === "ar" ? arabicCount(filtered.length, { one: "نتيجة واحدة", two: "نتيجتان", few: "نتائج", many: "نتيجة" }) : `${filtered.length} results`}</p> : null}<div className="signal-categories menu-scroll-fade" role="group" aria-label={text(lang, "تصنيفات المنيو", "Menu categories")}>{hasActiveOffers ? <PublicOffersFilter lang={lang} selected={categoryId === OFFERS_FILTER_ID} onClick={() => trackCategory(OFFERS_FILTER_ID)} className="signal-offers-filter" /> : null}<button type="button" aria-pressed={categoryId === "all"} onClick={() => trackCategory("all")}>{text(lang, "الكل", "All")}</button>{categories.map((c) => <button key={c.id} type="button" aria-pressed={categoryId === c.id} onClick={() => trackCategory(c.id)}>{text(lang, c.nameAr, c.nameEn)}</button>)}</div></div></div>
    <main className="signal-main">
      {categoryId === "all" && !query && featured.length ? <section className="signal-featured" aria-labelledby="signal-featured-title"><div className="signal-section-heading"><div><p>{text(lang, "مختارة لك", "Chosen for you")}</p><h2 id="signal-featured-title">{text(lang, "اختياراتنا", "Our picks")}</h2></div><span className="signal-heading-rule" /></div><div className="signal-featured-grid">{featured.map((p) => <article key={p.id} className="signal-featured-card-wrap"><button type="button" disabled={!p.isAvailable && !preview} aria-label={!p.isAvailable ? `${text(lang, p.nameAr, p.nameEn)} — ${text(lang, "نفد / غير متاح حالياً", "Sold out / currently unavailable")}` : undefined} onClick={() => selectProduct(p)} className={cn("signal-featured-card relative", !p.isAvailable && "opacity-60")}><MenuMedia src={p.imageUrl} alt={text(lang, p.nameAr, p.nameEn)} className="signal-featured-image" fallback={<DishPlaceholder name={text(lang, p.nameAr, p.nameEn)} />} /><ProductBadges lang={lang} offer={menu.productOffers?.[p.id]} soldOut={!p.isAvailable} labels={[...p.tags, ...p.dietaryLabels]} /><span className="signal-card-copy"><span className="signal-card-title">{text(lang, p.nameAr, p.nameEn)}</span>{p.descriptionAr || p.descriptionEn ? <span className="signal-card-description">{text(lang, p.descriptionAr, p.descriptionEn)}</span> : null}<span className="signal-card-price-row"><SignalPrice lang={lang} product={p} offer={menu.productOffers?.[p.id]} className="signal-card-price" /></span></span></button>{getQuickAddDecision(p, menu.productOptions?.[p.id]) === "eligible" ? <button type="button" onClick={() => addSimpleProduct(p)} className="signal-quick-add" aria-label={text(lang, `إضافة ${text(lang, p.nameAr, p.nameEn)} للسلة`, `Add ${text(lang, p.nameAr, p.nameEn)} to cart`)}><Plus className="size-4" aria-hidden="true" />{text(lang, "أضف", "Add")}</button> : null}</article>)}</div></section> : null}
      {filtered.length === 0 ? <section className="signal-empty"><div className="grid justify-items-center gap-3"><EmptyState title={query ? text(lang, "لا نتائج لبحثك", "No results for your search") : text(lang, "لا توجد أصناف هنا بعد", "No items here yet")} />{query || categoryId !== "all" ? <button type="button" onClick={() => { setQuery(""); setCategoryId("all"); }} className="min-h-11 rounded-full border border-line bg-paper px-4 text-sm font-medium">{text(lang, "مسح البحث والتصنيف", "Clear search and category")}</button> : null}</div></section> : (categoryId === "all" || categoryId === OFFERS_FILTER_ID ? categories : categories.filter((c) => c.id === categoryId)).map((category) => { const items = filtered.filter((p) => p.categoryId === category.id); if (!items.length) return null; if (categoryId === "all" && !query && isDuplicateBestSellerSection(category, items, new Set(featured.map((f) => f.id)))) return null; return <section key={category.id} id={`category-${category.id}`} className="signal-category" aria-labelledby={`category-${category.id}-title`}><div className="signal-section-heading"><div><p>{text(lang, "قسم", "Section")}</p><h2 id={`category-${category.id}-title`}>{text(lang, category.nameAr, category.nameEn)}</h2></div><span className="signal-heading-rule" /></div><ul>{items.map((p) => { const decision = getQuickAddDecision(p, menu.productOptions?.[p.id]); return <li key={p.id} className="signal-product-row"><div className="signal-product-card-wrap"><button type="button" disabled={!p.isAvailable && !preview} aria-label={!p.isAvailable ? `${text(lang, p.nameAr, p.nameEn)} — ${text(lang, "نفد / غير متاح حالياً", "Sold out / currently unavailable")}` : undefined} onClick={() => selectProduct(p)} data-unavailable={!p.isAvailable || undefined} className="signal-product-card"><span className="relative block size-[92px]"><MenuMedia src={p.imageUrl} alt={text(lang, p.nameAr, p.nameEn)} className="signal-product-image" fallback={<DishPlaceholder name={text(lang, p.nameAr, p.nameEn)} />} /><ProductBadges lang={lang} offer={menu.productOffers?.[p.id]} soldOut={!p.isAvailable} labels={[...p.tags, ...p.dietaryLabels]} /></span><span className="signal-product-copy"><span className="signal-product-name">{text(lang, p.nameAr, p.nameEn)}</span>{p.descriptionAr || p.descriptionEn ? <span className="signal-product-description">{text(lang, p.descriptionAr, p.descriptionEn)}</span> : null}<span className="signal-product-price-row"><SignalPrice lang={lang} product={p} offer={menu.productOffers?.[p.id]} className="signal-product-price" /></span><span className="signal-product-tags">{marketingBadge(p.dietaryLabels).rest.slice(0, 3).map((x) => <MenuBadge key={x} tone="muted">{x}</MenuBadge>)}</span></span></button>{decision === "eligible" ? <button type="button" onClick={() => addSimpleProduct(p)} className="signal-quick-add" aria-label={text(lang, `إضافة ${text(lang, p.nameAr, p.nameEn)} للسلة`, `Add ${text(lang, p.nameAr, p.nameEn)} to cart`)}><Plus className="size-4" aria-hidden="true" />{text(lang, "أضف للسلة", "Add to cart")}</button> : null}</div></li>; })}</ul></section>; })}
      {hours.length ? <section className="signal-hours" aria-labelledby="signal-hours-title"><div className="signal-section-heading"><div><p>{text(lang, "المعلومات", "Information")}</p><h2 id="signal-hours-title">{text(lang, "ساعات العمل", "Opening hours")}</h2></div><span className="signal-heading-rule" /></div><div className="signal-hours-grid">{[0,1,2,3,4,5,6].map((day) => { const h = hours.find((x) => x.weekday === day); return <div key={day}><span>{weekdayLabel(day, lang)}</span><span>{!h || h.isClosed ? text(lang, "مغلق", "Closed") : `${h.opensAt} – ${h.closesAt}`}</span></div>; })}</div>{branch.addressAr || branch.addressEn ? <p className="signal-address"><MapPin className="size-4" aria-hidden />{text(lang, branch.addressAr, branch.addressEn)}</p> : null}</section> : null}
    </main>
    <footer className="signal-footer">
      <div className="signal-footer-inner">
        <h2 className="signal-footer-title">{text(lang, tenant.nameAr, tenant.nameEn)}</h2>
        <p className="signal-footer-copy">
          {text(
            lang,
            tenant.taglineAr || tenant.nameAr,
            tenant.taglineEn || tenant.nameEn,
          )}
        </p>
        <div className="signal-footer-grid">
          <div>
            <p className="signal-footer-label">{text(lang, "الفرع", "Branch")}</p>
            <p>{text(lang, branch.nameAr, branch.nameEn)}</p>
          </div>
          <div>
            <p className="signal-footer-label">{text(lang, "الموقع", "Location")}</p>
            <p>{text(lang, branch.addressAr, branch.addressEn) || tenant.city}</p>
          </div>
          <div>
            <p className="signal-footer-label">{text(lang, "الحالة", "Status")}</p>
            <p>{status ? status.label : text(lang, "ساعات العمل", "Opening hours")}</p>
          </div>
        </div>
      </div>
    </footer>
    {cartCount ? <button type="button" onClick={() => setCartOpen(true)} aria-label={text(lang, `السلة ${cartCount} ${formatSar(cartTotal, lang)}`, `Cart ${cartCount} ${formatSar(cartTotal, lang)}`)} className="signal-cart-trigger"><ShoppingBag className="size-5" aria-hidden /><span>{text(lang, "الطلب", "Order")}</span><span className="signal-cart-count">{cartCount}</span><span>{formatSar(cartTotal, lang)}</span></button> : null}
    {selected ? <ProductDialog lang={lang} product={selected} options={menu.productOptions?.[selected.id]} offer={menu.productOffers?.[selected.id]} close={() => setSelectedId(null)} add={addToCart} submitting={submitting} /> : null}
    {cartOpen ? <CartDialog lang={lang} items={cart} setItems={setCart} close={() => setCartOpen(false)} submit={submit} submitting={submitting} error={error} preview={preview} /> : null}
    {success ? <div className="fixed inset-0 z-[70] grid place-items-center bg-black/55 p-4" role="presentation"><section role="dialog" aria-modal="true" aria-labelledby="signal-success-title" className="signal-success w-full max-w-sm bg-paper p-6 text-center shadow-2xl"><h2 id="signal-success-title" className="font-display text-xl font-semibold">{text(lang, "تم استلام طلبك", "Order received")}</h2><p className="mt-2 text-sm text-muted">{text(lang, "رقم الطلب", "Order number")} <strong className="text-ink">#{success.number}</strong></p><p className="mt-1 text-sm text-muted">{formatSar(success.total, lang)}</p><OrderRatingPrompt orderId={success.id} lang={lang} /><div className="mt-5 grid gap-2"><OrderReceiptButton orderId={success.id} className="w-full" /><button type="button" autoFocus onClick={() => setSuccess(null)} className="mt-5 h-11 w-full rounded-full bg-ink text-paper">{text(lang, "العودة للمنيو", "Back to menu")}</button></div></section></div> : null}
  </div>;
}
