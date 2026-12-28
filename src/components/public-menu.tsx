import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Clock, Instagram, MapPin, Minus, Phone, Plus, Search, ShoppingBag, X } from "lucide-react";
import { LangToggle } from "@/components/lang-toggle";
import { ShareMenuButton } from "@/components/share-menu-button";
import { OrderReceiptButton } from "@/components/order-receipt";
import { OrderRatingPrompt } from "@/components/order-rating-prompt";
import { EmptyState } from "@/components/state-panel";
import { useLang } from "@/lib/lang";
import { getFeaturedProducts, isDuplicateBestSellerSection } from "@/lib/menu/presentation";
import { PublicOffersFilter } from "@/components/public-offer-filter";
import { recordPublicEvent } from "@/lib/menu/public";
import { buildWhatsAppOrderUrl, buildWhatsAppUrl } from "@/lib/menu/public-actions";
import { submitPublicOrder } from "@/lib/menu/order-public";
import { getQuickAddDecision, quickAddKey } from "@/lib/menu/quick-add";
import { getActiveOfferProductIds, OFFERS_FILTER_ID } from "@/lib/menu/offers";
import { hasHighSalt, type Lang, type Product, type ProductOffer, type ProductOptions, type PublicMenu } from "@/lib/menu/types";
import { calculateOffer, isOfferCurrentlyActive } from "@/lib/menu/offers";
import { arabicCount, cn, formatSar, weekdayLabel } from "@/lib/utils";
import { getResponsiveImageSources } from "@/lib/menu/image";
import { listenForPublicMenuProductDetails } from "@/lib/menu/public-menu-events";
import { tenantAccentStyle } from "@/lib/theme/accent-contrast";
import { menuSearchMatches } from "@/lib/menu/search-normalize";
import { useModalAccessibility } from "@/components/use-modal-accessibility";
import { DishPlaceholder, ProductBadges } from "@/components/templates/menu-behavior";
import { cartLineSavings, cartLineTotal, cartOptionLabels, cartSavings, cartTotal as cartTotalOf, defaultRequiredSelections, marketingBadge, openStatus, previewOrderNote } from "@/components/templates/menu-behavior-logic";

const label = (lang: Lang, ar: string, en: string) => lang === "ar" ? ar : en;
const publicPricing = (menu: PublicMenu, product: Product) => { const offer = menu.productOffers?.[product.id]; if (!offer || !isOfferCurrentlyActive(offer)) return { price: product.price, original: null as number | null, offer: null as ProductOffer | null }; const calculation = calculateOffer(product.price, 0, 1, offer); return { price: calculation.discountedBaseUnitPrice, original: product.price, offer }; };
function PublicPrice({ menu, product, lang }: { menu: PublicMenu; product: Product; lang: Lang }) {
  const pricing = publicPricing(menu, product);
  if (!pricing.offer || pricing.original == null) return <bdi dir="ltr" className="text-sm font-medium text-accent tabular bidi-isolate">{formatSar(pricing.price, lang)}</bdi>;
  return <span className="flex flex-wrap items-center gap-2" data-public-offer={pricing.offer.id}>
      <bdi dir="ltr" className="text-sm font-medium text-accent tabular bidi-isolate">{pricing.offer.offerType === "bogo" ? formatSar(pricing.original, lang) : formatSar(pricing.price, lang)}</bdi>
      {pricing.offer.offerType !== "bogo" && pricing.original > pricing.price ? <del className="text-[13px] font-medium tabular line-through decoration-2 opacity-75 px-1" data-public-offer-original><bdi dir="ltr">{formatSar(pricing.original, lang)}</bdi></del> : null}
    </span>;
}

const value = (lang: Lang, ar: string, en: string) => lang === "ar" ? ar || en : en || ar;

type CartItem = {
  key: string;
  product: Product;
  options: ProductOptions;
  variantId: string;
  modifierOptionIds: string[];
  unitPrice: number;
  bogoBaseUnitPrice?: number;
  quantity: number;
};

function WhatsAppIcon() {
  return <svg viewBox="0 0 24 24" className="size-4 fill-current" aria-hidden="true"><path d="M19.05 4.91A9.82 9.82 0 0 0 12.04 2C6.5 2 2 6.49 2 12.05c0 1.77.46 3.45 1.28 4.92L2 22l5.16-1.35a9.96 9.96 0 0 0 4.88 1.24h.01c5.54 0 10.04-4.49 10.04-10.04 0-2.68-1.04-5.2-2.94-7.09Zm-7.01 15.4h-.01a8.28 8.28 0 0 1-4.22-1.16l-.3-.18-3.06.8.82-2.98-.2-.31a8.26 8.26 0 0 1-1.27-4.42c0-4.57 3.72-8.29 8.3-8.29 2.22 0 4.3.86 5.86 2.43a8.24 8.24 0 0 1 2.43 5.87c0 4.58-3.73 8.3-8.35 8.3Zm4.56-6.21c-.25-.12-1.47-.72-1.7-.81-.23-.08-.39-.12-.56.13-.16.24-.64.8-.78.97-.14.16-.29.18-.54.06-.25-.12-1.05-.39-2-1.23-.74-.66-1.24-1.47-1.38-1.72-.14-.24-.02-.38.11-.5.11-.11.25-.29.37-.43.12-.14.16-.24.25-.41.08-.16.04-.31-.02-.43-.06-.12-.56-1.34-.76-1.84-.2-.48-.4-.42-.56-.42h-.48c-.16 0-.43.06-.65.31-.22.24-.86.84-.86 2.05 0 1.2.88 2.37 1 2.53.12.16 1.73 2.64 4.2 3.7.59.25 1.04.41 1.4.52.59.18 1.13.16 1.56.1.47-.07 1.47-.6 1.67-1.18.21-.58.21-1.07.14-1.18-.06-.1-.23-.16-.48-.28Z" /></svg>;
}

function DishMedia({
  lang,
  product,
  className = "",
  imageWidth = 640,
  imageWidths,
  sizes,
  eager = false,
  fetchPriority = "low",
}: {
  lang: Lang;
  product: Product;
  className?: string;
  imageWidth?: number;
  imageWidths?: readonly number[];
  sizes?: string;
  eager?: boolean;
  fetchPriority?: "high" | "low" | "auto";
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [product.imageUrl]);
  const name = value(lang, product.nameAr, product.nameEn);

  if (!product.imageUrl || failed) return <div className={cn("grid place-items-center bg-sand text-muted", className)} aria-hidden="true"><DishPlaceholder name={name} /></div>;

  const { src, srcSet } = getResponsiveImageSources(product.imageUrl, {
    width: imageWidth,
    widths: imageWidths,
    quality: 76,
    fit: "crop",
  });

  return <img src={src} srcSet={srcSet} alt={name} loading={eager ? "eager" : "lazy"} decoding="async" fetchPriority={fetchPriority} sizes={srcSet ? sizes : undefined} className={cn("object-cover", className)} onError={() => setFailed(true)} />;
}

function ProductSheet({ lang, product, options, offer, close, addToCart, ordering }: { lang: Lang; product: Product; options?: ProductOptions; offer?: ProductOffer; close: () => void; addToCart: (item: CartItem) => void; ordering: boolean }) {
  const [variantId, setVariantId] = useState(options?.variants[0]?.id ?? "");
  const [selected, setSelected] = useState<string[]>(() => defaultRequiredSelections(options));
  const [error, setError] = useState("");
  useEffect(() => { setError(""); }, [selected]);
  const dialogRef = useRef<HTMLElement>(null); const closeRef = useRef<HTMLButtonElement>(null);
  const titleId = `product-details-title-${product.id}`;
  useModalAccessibility(true, close, dialogRef, closeRef);
  const variants = options?.variants ?? []; const groups = options?.groups.filter((g) => g.isActive) ?? [];
  const basePrice = variants.find((v) => v.id === variantId)?.price ?? product.price;
  const optionTotal = (options?.options ?? []).filter((o) => selected.includes(o.id)).reduce((sum, o) => sum + o.priceDelta, 0);
  const calculation = offer && isOfferCurrentlyActive(offer) ? calculateOffer(basePrice, optionTotal, 1, offer) : { discountedBaseUnitPrice: basePrice, discountAmount: 0, lineTotal: basePrice + optionTotal }; const total = calculation.discountedBaseUnitPrice + optionTotal;
  const toggle = (groupId: string, optionId: string, max: number) => setSelected((current) => {
    if (current.includes(optionId)) return current.filter((id) => id !== optionId);
    const count = current.filter((id) => (options?.options ?? []).some((o) => o.id === id && o.groupId === groupId)).length;
    if (count >= max) return current;
    return [...current, optionId];
  });
  const optionsIncomplete = groups.some((group) => { const count = selected.filter((id) => (options?.options ?? []).some((o) => o.id === id && o.groupId === group.id)).length; return count < group.minSelect || count > group.maxSelect; });
  const add = () => {
    for (const group of groups) {
      const count = selected.filter((id) => (options?.options ?? []).some((o) => o.id === id && o.groupId === group.id)).length;
      if (count < group.minSelect || count > group.maxSelect) { setError(label(lang, `أكمل اختيار «${group.nameAr}»`, `Complete “${group.nameEn || group.nameAr}”`)); return; }
    }
    addToCart({ key: `${product.id}:${variantId}:${[...selected].sort().join(",")}`, product, options: options ?? { variants: [], groups: [], options: [] }, variantId, modifierOptionIds: [...selected].sort(), unitPrice: total, bogoBaseUnitPrice: offer && isOfferCurrentlyActive(offer) && offer.offerType === "bogo" ? basePrice : undefined, quantity: 1 });
    close();
  };
  return <div className="fixed inset-0 z-50 grid items-end bg-black/45 sm:items-center sm:p-4" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
    <section ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby={titleId} className="max-h-[92dvh] w-full overflow-y-auto rounded-t-2xl bg-paper shadow-2xl sm:mx-auto sm:max-w-lg sm:rounded-2xl">
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-paper/95 px-4 py-3 backdrop-blur"><h2 id={titleId} className="text-sm font-medium">{label(lang, "تفاصيل الصنف", "Item details")}</h2><button ref={closeRef} type="button" onClick={close} aria-label={label(lang, "إغلاق", "Close")} className="grid size-11 place-items-center rounded-full hover:bg-sand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"><X className="size-5" aria-hidden="true" /></button></div>
      <div className="grid gap-5 p-4"><DishMedia
        lang={lang}
        product={product}
        imageWidth={960}
        imageWidths={[480, 640, 960]}
        sizes="(min-width: 640px) 32rem, calc(100vw - 2rem)"
        className="h-56 w-full rounded-xl"
      /><div className="grid gap-2"><p className="text-2xl font-semibold" aria-label={value(lang, product.nameAr, product.nameEn)}>{value(lang, product.nameAr, product.nameEn)}</p><p className="text-lg font-medium text-accent"><bdi dir="ltr" className="tabular bidi-isolate">{formatSar(total, lang)}</bdi></p>{offer && isOfferCurrentlyActive(offer) ? <div className="flex flex-wrap items-center gap-2 text-xs" data-public-offer={offer.id}><span className="font-medium text-accent">{offer.offerType === "bogo" ? label(lang, "الثاني مجاناً", "Second free") : value(lang, offer.labelAr, offer.labelEn) || label(lang, "عرض", "Offer")}</span>{offer.offerType !== "bogo" && calculation.discountedBaseUnitPrice < basePrice ? <del className="text-muted tabular"><bdi dir="ltr">{formatSar(basePrice, lang)}</bdi></del> : null}{offer.offerType === "bogo" ? <span className="w-full text-muted">{label(lang, "أضف قطعتين وستُحسب الثانية مجاناً في السلة.", "Add two and the second is free in your cart.")}</span> : null}</div> : null}{product.descriptionAr || product.descriptionEn ? <p className="text-sm leading-6 text-ink-soft">{value(lang, product.descriptionAr, product.descriptionEn)}</p> : null}</div>
        {product.tags.length ? <div className="flex flex-wrap gap-2">{product.tags.map((x) => <span key={x} dir="auto" className="rounded-full border border-line px-3 py-1 text-xs text-muted">#{x}</span>)}</div> : null}
        {product.dietaryLabels.length ? <div className="flex flex-wrap gap-2">{product.dietaryLabels.map((x) => <span key={x} dir="auto" className="rounded-full bg-sand px-3 py-1 text-xs">{x}</span>)}</div> : null}
        {product.allergens ? <p className="rounded-xl bg-sand p-3 text-xs leading-5" dir="auto"><strong>{label(lang, "مسببات الحساسية:", "Allergens:")}</strong> {product.allergens}</p> : null}
        {product.calories != null ? <p className="text-xs text-muted"><bdi dir="ltr" className="tabular bidi-isolate">{product.calories}</bdi> {label(lang, "سعرة حرارية", "calories")}</p> : null}
        {product.sodiumMg != null || product.caffeineMg != null ? <div className="grid gap-1 rounded-xl border border-line p-3 text-xs text-muted">
          {product.sodiumMg != null ? <p><bdi dir="ltr" className="tabular bidi-isolate">{product.sodiumMg}</bdi> {label(lang, "ملغ صوديوم", "mg sodium")}</p> : null}
          {product.caffeineMg != null ? <p><bdi dir="ltr" className="tabular bidi-isolate">{product.caffeineMg}</bdi> {label(lang, product.caffeineBasis === "per_100ml" ? "ملغ كافيين لكل 100 مل" : "ملغ كافيين لكل كوب", product.caffeineBasis === "per_100ml" ? "mg caffeine per 100 ml" : "mg caffeine per cup")}</p> : null}
          {hasHighSalt(product) ? <p role="note" className="font-medium text-bad">{label(lang, "تنبيه: هذا الصنف مرتفع الملح.", "Salt warning: this item is high in salt.")}</p> : null}
        </div> : null}
        {variants.length ? <fieldset className="grid gap-2 border-t border-line pt-4"><legend className="text-sm font-medium">{label(lang, "الحجم", "Size")}</legend>{variants.map((v) => <label key={v.id} className={cn("flex min-h-12 cursor-pointer items-center justify-between rounded-xl border p-3", variantId === v.id ? "border-ink bg-sand" : "border-line")}><span className="flex items-center gap-2"><input type="radio" name={`product-variant-${product.id}`} checked={variantId === v.id} onChange={() => setVariantId(v.id)} />{value(lang, v.nameAr, v.nameEn)}</span><bdi dir="ltr" className="text-sm text-accent tabular bidi-isolate">{formatSar(v.price, lang)}</bdi></label>)}</fieldset> : null}
        {groups.map((g) => { const items = (options?.options ?? []).filter((o) => o.groupId === g.id && o.isAvailable); const groupTitleId = `modifier-group-${g.id}`; return <fieldset key={g.id} aria-labelledby={groupTitleId} className="grid gap-2 border-t border-line pt-4"><div><legend id={groupTitleId} className="text-sm font-medium">{value(lang, g.nameAr, g.nameEn)} {g.isRequired ? <span className="text-bad" aria-hidden="true">*</span> : null}</legend><p className="text-xs text-muted">{label(lang, `اختر من ${g.minSelect} إلى ${g.maxSelect}`, `Choose ${g.minSelect} to ${g.maxSelect}`)}</p></div>{items.map((o) => <label key={o.id} className="flex min-h-12 cursor-pointer items-center justify-between rounded-xl border border-line p-3"><span className="flex items-center gap-2"><input type={g.maxSelect === 1 ? "radio" : "checkbox"} name={`modifier-${product.id}-${g.id}`} checked={selected.includes(o.id)} onChange={() => toggle(g.id, o.id, g.maxSelect)} />{value(lang, o.nameAr, o.nameEn)}</span><bdi dir="ltr" className="text-sm text-accent tabular bidi-isolate">{o.priceDelta === 0 ? "—" : `${o.priceDelta > 0 ? "+" : ""}${formatSar(o.priceDelta, lang)}`}</bdi></label>)}</fieldset>; })}
        <div className="sticky bottom-0 -mx-4 -mb-4 grid gap-2 border-t border-line bg-paper/95 px-4 py-3 backdrop-blur">
        {error ? <p role="alert" aria-live="assertive" className="rounded-xl bg-bad/10 p-3 text-sm text-bad">{error}</p> : null}
        <button type="button" onClick={add} disabled={ordering || !product.isAvailable} aria-disabled={optionsIncomplete || undefined} className={cn("h-12 rounded-xl bg-ink px-4 font-medium text-paper disabled:cursor-not-allowed disabled:bg-sand disabled:text-muted disabled:opacity-100", optionsIncomplete && product.isAvailable && "opacity-45 saturate-50")}>{!product.isAvailable ? label(lang, "نفد / غير متاح", "Sold out") : label(lang, `أضف للطلب · ${formatSar(total, lang)}`, `Add to order · ${formatSar(total, lang)}`)}</button>
        </div>
      </div>
    </section>
  </div>;
}

function CartDrawer({ tenant, branch, lang, items, setItems, close, submit, submitting, error, preview = false }: { tenant: PublicMenu["tenant"]; branch: PublicMenu["branch"]; lang: Lang; preview?: boolean; items: CartItem[]; setItems: (items: CartItem[]) => void; close: () => void; submit: (customer: { name: string; phone: string; email: string; notes: string }) => void; submitting: boolean; error: string }) {
  const [name, setName] = useState(""); const [phone, setPhone] = useState(""); const [email, setEmail] = useState(""); const [notes, setNotes] = useState("");
  const dialogRef = useRef<HTMLElement>(null); const closeRef = useRef<HTMLButtonElement>(null); useModalAccessibility(true, close, dialogRef, closeRef);
  const total = cartTotalOf(items); const savings = cartSavings(items); const count = items.reduce((sum, item) => sum + item.quantity, 0);
  const whatsappOrder = buildWhatsAppOrderUrl(tenant, branch, lang, items.map((item) => ({ name: value(lang, item.product.nameAr, item.product.nameEn), quantity: item.quantity, lineTotal: cartLineTotal(item), options: [item.options.variants.find((v) => v.id === item.variantId), ...item.options.options.filter((o) => item.modifierOptionIds.includes(o.id))].filter(Boolean).map((option) => value(lang, option!.nameAr, option!.nameEn)) })), total, notes);
  const trackWhatsApp = () => { void recordPublicEvent({ data: { slug: tenant.slug, branchSlug: branch.slug, eventType: "whatsapp", lang } }); };
  const changeQty = (key: string, delta: number) => setItems(items.flatMap((item) => item.key !== key ? [item] : item.quantity + delta <= 0 ? [] : [{ ...item, quantity: Math.min(20, item.quantity + delta) }]));
  return <div className="fixed inset-0 z-[60] bg-black/45" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
    <section ref={dialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="cart-title" className="ms-auto flex h-full w-full max-w-lg flex-col bg-paper shadow-2xl">
      <div className="flex items-center justify-between border-b border-line px-4 py-4"><div><h2 id="cart-title" className="text-lg font-semibold">{label(lang, "طلبك", "Your order")}</h2><p className="text-xs text-muted" aria-live="polite">{count} {label(lang, "صنف", "items")}</p></div><button ref={closeRef} type="button" onClick={close} aria-label={label(lang, "إغلاق", "Close")} className="grid size-11 place-items-center rounded-full hover:bg-sand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"><X className="size-5" aria-hidden="true" /></button></div>
      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {items.length === 0 ? <EmptyState title={label(lang, "السلة فارغة", "Your cart is empty")} /> : items.map((item) => { return <div key={item.key} className="rounded-xl border border-line p-3"><div className="flex gap-3"><DishMedia
        lang={lang}
        product={item.product}
        imageWidth={160}
        imageWidths={[96, 160]}
        sizes="64px"
        className="size-16 shrink-0 rounded-lg"
      /><div className="min-w-0 flex-1"><p className="line-clamp-2 font-medium" dir="auto">{value(lang, item.product.nameAr, item.product.nameEn)}</p>{cartOptionLabels(item.options, item.variantId, item.modifierOptionIds, lang).length ? <p className="text-xs text-muted" dir="auto">{cartOptionLabels(item.options, item.variantId, item.modifierOptionIds, lang).join(" · ")}</p> : null}<p className="mt-1 text-sm font-medium text-accent"><bdi dir="ltr" className="tabular bidi-isolate">{formatSar(cartLineTotal(item), lang)}</bdi></p>{cartLineSavings(item) > 0 ? <p className="text-xs font-medium text-success">{label(lang, "الثاني مجاناً", "Second free")} −{formatSar(cartLineSavings(item), lang)}</p> : null}</div></div><div className="mt-3 flex items-center justify-end gap-2"><button type="button" onClick={() => changeQty(item.key, -1)} className="grid size-11 place-items-center rounded-lg border border-line" aria-label={label(lang, "تقليل الكمية", "Decrease quantity")}><Minus className="size-4" aria-hidden="true" /></button><span className="min-w-7 text-center tabular">{item.quantity}</span><button type="button" onClick={() => changeQty(item.key, 1)} className="grid size-11 place-items-center rounded-lg border border-line" aria-label={label(lang, "زيادة الكمية", "Increase quantity")}><Plus className="size-4" aria-hidden="true" /></button></div></div>; })}
        {items.length ? <fieldset className="grid gap-3 border-t border-line pt-4"><legend className="text-sm font-semibold">{label(lang, "بيانات العميل", "Customer details")}</legend><div className="grid gap-1"><label htmlFor="order-name" className="text-sm">{label(lang, "الاسم", "Name")} <span aria-hidden="true">*</span></label><input id="order-name" required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder={label(lang, "الاسم", "Name")} className="h-11 rounded-xl border border-line bg-paper px-3 text-sm" /></div><div className="grid gap-1"><label htmlFor="order-phone" className="text-sm">{label(lang, "رقم الجوال", "Phone")} <span aria-hidden="true">*</span></label><input id="order-phone" required value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" type="tel" autoComplete="tel" dir="ltr" placeholder={label(lang, "رقم الجوال", "Phone")} className="h-11 rounded-xl border border-line bg-paper px-3 text-sm" /></div><div className="grid gap-1"><label htmlFor="order-email" className="text-sm">{label(lang, "البريد الإلكتروني (اختياري)", "Email (optional)")}</label><input id="order-email" value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="email" dir="ltr" placeholder={label(lang, "البريد الإلكتروني", "Email")} className="h-11 rounded-xl border border-line bg-paper px-3 text-sm" /></div><div className="grid gap-1"><label htmlFor="order-notes" className="text-sm">{label(lang, "ملاحظات على الطلب", "Order notes")}</label><textarea id="order-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={label(lang, "ملاحظات على الطلب", "Order notes")} className="min-h-24 rounded-xl border border-line p-3 text-sm" dir="auto" /></div>{error ? <p role="alert" aria-live="assertive" className="rounded-xl bg-bad/10 p-3 text-sm text-bad">{error}</p> : null}</fieldset> : null}
      </div>
      {items.length ? <div className="border-t border-line bg-paper p-4">{savings > 0 ? <div className="mb-1 flex items-center justify-between text-sm font-medium text-success"><span>{label(lang, "الثاني مجاناً — وفّرت", "Second free — you saved")}</span><span className="tabular">−{formatSar(savings, lang)}</span></div> : null}<div className="mb-3 flex items-center justify-between"><span className="text-sm text-muted">{label(lang, "الإجمالي", "Total")}</span><strong className="text-lg text-accent"><bdi dir="ltr" className="tabular bidi-isolate">{formatSar(total, lang)}</bdi></strong></div><div className="grid gap-2"><button type="button" disabled={preview || submitting || name.trim().length < 2 || phone.trim().length < 8} aria-describedby="cart-submit-hint" onClick={() => submit({ name, phone, email, notes })} className="h-12 w-full rounded-xl bg-ink font-medium text-paper disabled:bg-sand disabled:text-muted disabled:opacity-100">{submitting ? label(lang, "جاري إرسال الطلب…", "Submitting…") : label(lang, "تأكيد إرسال الطلب", "Submit order")}</button>{preview ? <p id="cart-submit-hint" className="text-xs text-muted">{previewOrderNote(lang)}</p> : name.trim().length < 2 || phone.trim().length < 8 ? <p id="cart-submit-hint" className="text-xs text-muted">{label(lang, "أدخل الاسم ورقم الجوال لتفعيل تأكيد الطلب.", "Enter your name and phone to enable order confirmation.")}</p> : <p id="cart-submit-hint" className="sr-only">{label(lang, "جاهز للإرسال", "Ready to submit")}</p>}{whatsappOrder && !preview ? <a href={whatsappOrder} target="_blank" rel="noreferrer" onClick={trackWhatsApp} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-success/30 bg-success/10 font-medium text-ink"><WhatsAppIcon />{label(lang, "إرسال الطلب عبر واتساب", "Send order via WhatsApp")}</a> : null}</div></div> : null}
    </section>
  </div>;
}


export function PublicMenuView({ menu, preview = false, shareInHeader = true }: { menu: PublicMenu; preview?: boolean; shareInHeader?: boolean }) {
  const { lang } = useLang(); const { tenant, branch, branches, hours, categories, products } = menu;
  const [query, setQuery] = useState(""); const [categoryId, setCategoryId] = useState("all"); const [selectedId, setSelectedId] = useState<string | null>(null); const [cart, setCart] = useState<CartItem[]>([]); const [cartOpen, setCartOpen] = useState(false); const [submitting, setSubmitting] = useState(false); const [orderError, setOrderError] = useState(""); const [successOrder, setSuccessOrder] = useState<{ id: string; number: number; total: number; currency: string } | null>(null); const searchTrackedRef = useRef(false);
  const visible = products; const selected = visible.find((p) => p.id === selectedId && (preview || p.isAvailable)); // «اختياراتنا» is only what the owner chose — offers never auto-fill it,
  // and preview excludes sold-out items exactly like the live menu.
  const featured = getFeaturedProducts(visible);
  const activeOfferProductIds = getActiveOfferProductIds(visible.map((p) => p.id), menu.productOffers);
  const hasActiveOffers = activeOfferProductIds.size > 0;
  const filtered = useMemo(() => visible.filter((p) => (categoryId === "all" || (categoryId === OFFERS_FILTER_ID ? activeOfferProductIds.has(p.id) : p.categoryId === categoryId)) && menuSearchMatches(query, [p.nameAr, p.nameEn, p.descriptionAr, p.descriptionEn, ...p.tags, ...p.dietaryLabels])), [visible, query, categoryId, activeOfferProductIds]);
  const status = openStatus(hours, lang); const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0); const cartTotal = cartTotalOf(cart);
  useEffect(() => { if (preview) return; void recordPublicEvent({ data: { slug: tenant.slug, branchSlug: branch.slug, eventType: new URLSearchParams(window.location.search).get("src") === "qr" ? "qr_scan" : "visit", lang } }); }, [tenant.slug, branch.slug, lang, preview]);
  useEffect(() => {
    if (preview || searchTrackedRef.current || !query.trim()) return;
    searchTrackedRef.current = true;
    void recordPublicEvent({ data: { slug: tenant.slug, branchSlug: branch.slug, eventType: "search", lang } });
  }, [branch.slug, lang, preview, query, tenant.slug]);
  const trackProduct = useCallback((p: Product) => { setSelectedId(p.id); if (!preview) void recordPublicEvent({ data: { slug: tenant.slug, branchSlug: branch.slug, productId: p.id, eventType: "product_view", lang } }); }, [branch.slug, lang, preview, tenant.slug]);
  useEffect(() => listenForPublicMenuProductDetails((productId) => { const product = visible.find((p) => p.id === productId); if (product) trackProduct(product); }), [trackProduct, visible]);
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
  const addSimpleProduct = (product: Product) => { if (getQuickAddDecision(product, menu.productOptions?.[product.id]) !== "eligible") return; addToCart({ key: quickAddKey(product.id), product, options: menu.productOptions?.[product.id] ?? { variants: [], groups: [], options: [] }, variantId: "", modifierOptionIds: [], unitPrice: publicPricing(menu, product).price, bogoBaseUnitPrice: publicPricing(menu, product).offer?.offerType === "bogo" ? product.price : undefined, quantity: 1 }); };
  const submit = async (customer: { name: string; phone: string; email: string; notes: string }) => { if (preview) return; setSubmitting(true); setOrderError(""); const search = new URLSearchParams(window.location.search); const tableQrToken = search.get("table") || undefined; const source = tableQrToken || search.get("src") === "qr" ? "qr" : "web"; const result = await submitPublicOrder({ data: { slug: tenant.slug, branchSlug: branch.slug, source, tableQrToken, customerName: customer.name, customerPhone: customer.phone, customerEmail: customer.email, notes: customer.notes, items: cart.map((item) => ({ productId: item.product.id, quantity: item.quantity, selected: { variantId: item.variantId || null, modifierOptionIds: item.modifierOptionIds } })) } }); setSubmitting(false); if (!result.ok) { setOrderError(result.error); return; } setCart([]); setCartOpen(false); setSuccessOrder({ id: result.data.orderId, number: result.data.orderNumber, total: result.data.total, currency: result.data.currency }); };
  const wa = buildWhatsAppUrl(tenant, lang);
  const trackWhatsApp = () => { if (!preview) void recordPublicEvent({ data: { slug: tenant.slug, branchSlug: branch.slug, eventType: "whatsapp", lang } }); };

  return <div data-menu-surface className="menu-public-shell min-h-dvh bg-paper text-ink" style={{ ...tenantAccentStyle(tenant.accentColor), "--menu-ink": tenant.primaryColor } as CSSProperties}>
    {preview ? <div className="owner-preview-banner bg-ink px-4 py-2 text-center text-xs text-paper" role="status">{label(lang, "معاينة المالك — هذه ليست النسخة المنشورة", "Owner preview — this is not the published version")}</div> : null}
    <header className="relative overflow-hidden bg-ink text-paper"><div className="absolute inset-0 opacity-45" style={{ background: tenant.coverUrl ? `center/cover url(${tenant.coverUrl})` : `radial-gradient(100% 80% at 85% 0%, ${tenant.accentColor} 0%, transparent 55%)` }} aria-hidden="true" /><div className="relative mx-auto grid max-w-2xl gap-2 px-4 pb-4 pt-4 lg:max-w-5xl">
      <div className="flex items-start justify-between gap-3"><div className="flex items-center gap-3">{tenant.logoUrl ? <img src={tenant.logoUrl} alt="" decoding="async" className="size-12 rounded-xl object-cover" /> : <div className="grid size-12 place-items-center rounded-xl bg-[var(--menu-accent)] font-semibold" aria-hidden="true">{tenant.nameAr.slice(0, 1)}</div>}<div><p className="text-xs text-paper/70">{tenant.city}</p><h1 className="font-display text-2xl font-semibold" dir="auto">{value(lang, tenant.nameAr, tenant.nameEn)}</h1></div></div><LangToggle /></div>
      {tenant.taglineAr || tenant.taglineEn ? <p className="text-sm text-paper/80" dir="auto">{value(lang, tenant.taglineAr, tenant.taglineEn)}</p> : null}<div className="flex flex-wrap gap-2 text-xs">{status ? <span className="rounded-full bg-paper/10 px-3 py-1">{status.label}</span> : null}<span className="rounded-full bg-paper/10 px-3 py-1" dir="auto">{value(lang, branch.nameAr, branch.nameEn)}</span></div>
      <div className="flex gap-2 overflow-x-auto no-scrollbar">{wa ? <a href={wa} onClick={trackWhatsApp} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--menu-accent)] px-3 text-sm font-medium"><WhatsAppIcon />{label(lang, "واتساب", "WhatsApp")}</a> : null}{branch.mapsUrl ? <a href={branch.mapsUrl} aria-label={label(lang, "الموقع", "Location")} title={label(lang, "الموقع", "Location")} className="grid size-11 shrink-0 place-items-center rounded-xl bg-paper/10"><MapPin className="size-5" aria-hidden="true" /></a> : null}{branch.phone ? <a href={`tel:${branch.phone}`} dir="ltr" aria-label={label(lang, "اتصال", "Call")} title={label(lang, "اتصال", "Call")} className="grid size-11 shrink-0 place-items-center rounded-xl bg-paper/10"><Phone className="size-5" aria-hidden="true" /></a> : null}{tenant.instagramUrl ? <a href={tenant.instagramUrl} aria-label="Instagram" title="Instagram" className="grid size-11 shrink-0 place-items-center rounded-xl bg-paper/10"><Instagram className="size-5" aria-hidden="true" /></a> : null}{!preview && shareInHeader ? <ShareMenuButton variant="icon" lang={lang} restaurantName={value(lang, tenant.nameAr, tenant.nameEn)} branchName={value(lang, branch.nameAr, branch.nameEn)} /> : null}</div>
    </div></header>
    {branches.length > 1 ? <nav aria-label={label(lang, "الفروع", "Branches")} className="menu-scroll-fade mx-auto flex max-w-2xl gap-2 overflow-x-auto px-4 py-3 lg:max-w-5xl no-scrollbar">{branches.map((b) => <a key={b.id} href={`/m/${tenant.slug}/${b.slug}`} className={cn("shrink-0 rounded-full border px-3 py-1.5 text-sm", b.id === branch.id ? "border-ink bg-ink text-paper" : "border-line")}><bdi dir="auto">{value(lang, b.nameAr, b.nameEn)}</bdi></a>)}</nav> : null}
    <div className="sticky top-0 z-20 border-b border-line bg-paper/95 backdrop-blur"><div className="mx-auto grid max-w-2xl gap-3 px-4 py-3 lg:max-w-5xl"><label className="relative block"><span className="sr-only">{label(lang, "بحث في المنيو", "Search menu")}</span><Search className="pointer-events-none absolute top-1/2 size-4 -translate-y-1/2 text-muted start-3" aria-hidden="true" /><input value={query} onChange={(e) => setQuery(e.target.value)} aria-label={label(lang, "بحث في المنيو", "Search menu")} placeholder={label(lang, "ابحث في المنيو", "Search menu")} className="h-11 w-full rounded-xl border border-line bg-paper pe-11 ps-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink" />{query ? <button type="button" onClick={() => setQuery("")} aria-label={label(lang, "مسح البحث", "Clear search")} className="absolute top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full text-muted end-0"><X className="size-4" aria-hidden="true" /></button> : null}</label>{query ? <p className="text-xs text-muted" aria-live="polite">{lang === "ar" ? arabicCount(filtered.length, { one: "نتيجة واحدة", two: "نتيجتان", few: "نتائج", many: "نتيجة" }) : `${filtered.length} results`}</p> : null}<div className="menu-scroll-fade flex gap-2 overflow-x-auto no-scrollbar" role="group" aria-label={label(lang, "تصنيفات المنيو", "Menu categories")}>{hasActiveOffers ? <PublicOffersFilter lang={lang} selected={categoryId === OFFERS_FILTER_ID} onClick={() => trackCategory(OFFERS_FILTER_ID)} /> : null}<button type="button" onClick={() => trackCategory("all")} aria-pressed={categoryId === "all"} className={cn("min-h-11 shrink-0 rounded-full px-3 text-sm", categoryId === "all" ? "bg-ink text-paper" : "bg-sand text-ink-soft")}>{label(lang, "الكل", "All")}</button>{categories.map((c) => <button key={c.id} type="button" onClick={() => trackCategory(c.id)} aria-pressed={categoryId === c.id} className={cn("min-h-11 shrink-0 rounded-full px-3 text-sm", categoryId === c.id ? "bg-ink text-paper" : "bg-sand text-ink-soft")}>{value(lang, c.nameAr, c.nameEn)}</button>)}</div></div></div>
    <main className={cn("mx-auto grid max-w-2xl gap-7 px-4 py-6 lg:max-w-5xl", tenant.themeKey === "gallery" && cartCount === 0 ? "pb-10" : "pb-32")}>
      {featured.length && categoryId === "all" && !query ? <section className="grid gap-3" aria-labelledby="featured-heading"><h2 id="featured-heading" className="text-sm font-medium text-muted">{label(lang, "اختياراتنا", "Our picks")}</h2><div className="menu-scroll-fade-mobile -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 no-scrollbar sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 lg:grid-cols-6">{featured.map((p) => { const decision = getQuickAddDecision(p, menu.productOptions?.[p.id]); return <article key={p.id} className="menu-featured-card-shell w-40 shrink-0 snap-start sm:w-auto"><button type="button" disabled={!p.isAvailable && !preview} onClick={() => trackProduct(p)} aria-label={!p.isAvailable ? `${value(lang, p.nameAr, p.nameEn)} — ${label(lang, "نفد / غير متاح حالياً", "Sold out / currently unavailable")}` : undefined} className={cn("relative block min-h-11 w-full text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink", !p.isAvailable && "opacity-60")}><DishMedia
        lang={lang}
          product={p}
          imageWidth={640}
          imageWidths={[320, 480, 640, 960]}
          sizes="(min-width: 768px) 240px, (min-width: 640px) calc((100vw - 3.5rem) / 3), calc((100vw - 2.75rem) / 2)"
          className="h-32 w-full"
        /><ProductBadges lang={lang} offer={menu.productOffers?.[p.id]} soldOut={!p.isAvailable} labels={[...p.tags, ...p.dietaryLabels]} /><span className="menu-featured-card-copy"><span className="menu-featured-card-title line-clamp-2 font-medium" dir="auto">{value(lang, p.nameAr, p.nameEn)}</span><span className="menu-featured-card-price"><PublicPrice menu={menu} product={p} lang={lang} /></span></span></button>{decision === "eligible" ? <button type="button" onClick={() => addSimpleProduct(p)} className="public-menu-quick-add mx-3 mb-3 flex min-h-11 w-[calc(100%-1.5rem)] items-center justify-center gap-2 rounded-xl border border-line bg-sand px-3 text-sm font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink" aria-label={label(lang, `إضافة ${value(lang, p.nameAr, p.nameEn)} للسلة`, `Add ${value(lang, p.nameAr, p.nameEn)} to cart`)}><Plus className="size-4" aria-hidden="true" />{label(lang, "أضف", "Add")}</button> : null}</article>; })}</div></section> : null}
      {filtered.length === 0 ? <div className="grid justify-items-center gap-3"><EmptyState title={query ? label(lang, "لا نتائج لبحثك", "No results for your search") : label(lang, "لا توجد أصناف هنا بعد", "No items here yet")} />{query || categoryId !== "all" ? <button type="button" onClick={() => { setQuery(""); setCategoryId("all"); }} className="min-h-11 rounded-full border border-line bg-paper px-4 text-sm font-medium">{label(lang, "مسح البحث والتصنيف", "Clear search and category")}</button> : null}</div> : (categoryId === "all" || categoryId === OFFERS_FILTER_ID ? categories : categories.filter((c) => c.id === categoryId)).map((c) => { const items = filtered.filter((p) => p.categoryId === c.id); if (!items.length) return null; if (categoryId === "all" && !query && isDuplicateBestSellerSection(c, items, new Set(featured.map((f) => f.id)))) return null; return <section key={c.id} className="grid gap-3" aria-labelledby={`category-${c.id}`}><h2 id={`category-${c.id}`} className="text-xl font-semibold" dir="auto">{value(lang, c.nameAr, c.nameEn)}</h2><ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{items.map((p) => { const decision = getQuickAddDecision(p, menu.productOptions?.[p.id]); return <li key={p.id} className="grid gap-2"><div className="grid min-h-11 w-full grid-cols-[96px_1fr] overflow-hidden rounded-xl border border-line bg-paper shadow-sm"><button type="button" disabled={!p.isAvailable && !preview} onClick={() => trackProduct(p)} className={cn("col-span-2 grid grid-cols-[96px_1fr] gap-3 p-2 text-start", !p.isAvailable && "opacity-60") + " focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"} data-unavailable={!p.isAvailable || undefined} aria-label={!p.isAvailable ? `${value(lang, p.nameAr, p.nameEn)} — ${label(lang, "نفد / غير متاح حالياً", "Sold out / currently unavailable")}` : undefined} ><span className="relative block h-24 w-24 sm:h-28 sm:w-28"><DishMedia
        lang={lang}
          product={p}
          imageWidth={448}
          imageWidths={[192, 320, 448]}
          sizes="(min-width: 768px) 112px, 96px"
          className="h-24 w-24 rounded-lg sm:h-28 sm:w-28"
        /><ProductBadges lang={lang} offer={menu.productOffers?.[p.id]} soldOut={!p.isAvailable} labels={[...p.tags, ...p.dietaryLabels]} /></span><span className="grid min-w-0 content-center gap-1"><span className="menu-item-title line-clamp-2 font-medium" dir="auto">{value(lang, p.nameAr, p.nameEn)}</span><span className="menu-item-desc line-clamp-2 text-sm text-muted" dir="auto">{value(lang, p.descriptionAr, p.descriptionEn)}</span><PublicPrice menu={menu} product={p} lang={lang} />{marketingBadge(p.dietaryLabels).rest.length ? <span className="text-xs text-muted" dir="auto">{marketingBadge(p.dietaryLabels).rest.slice(0, 2).join(" · ")}</span> : null}</span></button>{decision === "eligible" ? <button type="button" onClick={() => addSimpleProduct(p)} className="public-menu-quick-add col-span-2 mx-2 mb-2 flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-sand px-3 text-sm font-medium text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink" aria-label={label(lang, `إضافة ${value(lang, p.nameAr, p.nameEn)} للسلة`, `Add ${value(lang, p.nameAr, p.nameEn)} to cart`)}><Plus className="size-4" aria-hidden="true" />{label(lang, "أضف للسلة", "Add to cart")}</button> : null}{decision === "requires-options" ? <button type="button" onClick={() => trackProduct(p)} className="public-menu-options-action col-span-2 mx-2 mb-2 flex min-h-11 items-center justify-center rounded-xl border border-line px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink">{label(lang, "اختر الخيارات", "Choose options")}</button> : null}</div></li>; })}</ul></section>; })}
      {hours.length ? <section className="grid gap-3 rounded-2xl border border-line bg-sand p-4" aria-labelledby="hours-heading"><div className="flex items-center gap-2"><Clock className="size-4" aria-hidden="true" /><h2 id="hours-heading" className="font-medium">{label(lang, "ساعات العمل", "Opening hours")}</h2></div>{[0,1,2,3,4,5,6].map((d) => { const h = hours.find((x) => x.weekday === d); return <div key={d} className="flex justify-between text-sm"><span>{weekdayLabel(d, lang)}</span><bdi dir="ltr" className="text-muted tabular bidi-isolate">{!h || h.isClosed ? label(lang, "مغلق", "Closed") : `${h.opensAt} – ${h.closesAt}`}</bdi></div>; })}</section> : null}
    </main>
    {!(tenant.themeKey === "gallery" && cartCount === 0) ? <nav aria-label={label(lang, "إجراءات المنيو", "Menu actions")} className="public-menu-bottom-bar fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-lg items-center gap-2 rounded-2xl border border-line bg-paper/95 p-2 shadow-2xl backdrop-blur sm:bottom-5 sm:gap-3 sm:p-2.5"><button type="button" onClick={() => setCartOpen(true)} aria-label={label(lang, `السلة، ${cartCount} ${label(lang, "صنف", "items")}`, `Cart, ${cartCount} ${label(lang, "صنف", "items")}`)} className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-ink px-3 text-sm font-medium text-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"><ShoppingBag className="size-5" aria-hidden="true" /><span>{label(lang, "السلة", "Cart")}</span><span className="rounded-full bg-paper/15 px-2 py-0.5 tabular" aria-live="polite">{cartCount}</span>{cartCount ? <bdi dir="ltr" className="hidden sm:inline tabular bidi-isolate">{formatSar(cartTotal, lang)}</bdi> : null}</button>{wa ? <a href={wa} onClick={trackWhatsApp} aria-label={label(lang, "التواصل عبر واتساب", "Contact on WhatsApp")} className="grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-paper text-ink" title={label(lang, "واتساب", "WhatsApp")}><WhatsAppIcon /></a> : null}{branch.mapsUrl ? <a href={branch.mapsUrl} aria-label={label(lang, "الموقع", "Location")} className="grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-paper text-ink" title={label(lang, "الموقع", "Location")}><MapPin className="size-5" aria-hidden="true" /></a> : null}{branch.phone ? <a href={`tel:${branch.phone}`} aria-label={label(lang, "اتصال", "Call")} dir="ltr" className="grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-paper text-ink" title={label(lang, "اتصال", "Call")}><Phone className="size-5" aria-hidden="true" /></a> : null}</nav> : null}
    {selected ? <ProductSheet lang={lang} product={selected} options={menu.productOptions?.[selected.id]} offer={menu.productOffers?.[selected.id]} close={() => setSelectedId(null)} addToCart={addToCart} ordering={submitting} /> : null}
    {cartOpen ? <CartDrawer tenant={tenant} branch={branch} lang={lang} items={cart} setItems={setCart} close={() => setCartOpen(false)} submit={submit} submitting={submitting} error={orderError} preview={preview} /> : null}
    {successOrder ? <div className="fixed inset-0 z-[70] grid place-items-center bg-black/45 p-4" role="presentation"><section role="alertdialog" aria-modal="true" aria-labelledby="order-success-title" className="w-full max-w-sm rounded-2xl bg-paper p-6 text-center shadow-2xl"><div className="mx-auto mb-4 grid size-14 place-items-center rounded-full bg-sand text-xl" aria-hidden="true">✓</div><h2 id="order-success-title" className="text-xl font-semibold">{label(lang, "تم استلام طلبك", "Order received")}</h2><p className="mt-2 text-sm text-muted">{label(lang, "رقم الطلب", "Order number")} <strong className="text-ink"><bdi dir="ltr" className="tabular bidi-isolate">#{successOrder.number}</bdi></strong></p><p className="mt-1 text-sm text-muted"><bdi dir="ltr" className="tabular bidi-isolate">{formatSar(successOrder.total, lang)}</bdi></p><OrderRatingPrompt orderId={successOrder.id} lang={lang} /><div className="mt-5 grid gap-2"><OrderReceiptButton orderId={successOrder.id} className="w-full" /><button type="button" autoFocus onClick={() => setSuccessOrder(null)} className="h-11 w-full rounded-xl bg-ink text-sm font-medium text-paper">{label(lang, "العودة للمنيو", "Back to menu")}</button></div></section></div> : null}
  </div>;
}
