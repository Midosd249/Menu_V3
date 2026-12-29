import { useEffect, useMemo, useState } from "react";
import { useRouterState } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";
import { Flash, Sheet } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { StudioMenuWorkspace } from "@/components/studio-menu-workspace";
import { useLang } from "@/lib/lang";
import { compressImageFile } from "@/lib/menu/image";
import { copy, t } from "@/lib/menu/i18n";
import { generateMenuAi, runMenuQa, type MenuQaResult } from "@/lib/menu/ai";
import { deleteCategory, deleteProduct, getMenuOrdering, reorderFeatured, reorderMenu, saveCategory, saveProduct, toggleProduct, type MenuOrdering } from "@/lib/menu/owner";
import { featuredPosition, MAX_FEATURED_ITEMS, sortFeaturedProducts } from "@/lib/menu/presentation";
import { useStudio, useStudioFlash } from "@/lib/menu/studio";
import type { Product } from "@/lib/menu/types";
import { formatSar } from "@/lib/utils";
import { ProductOptionsOrderingPanel } from "@/components/product-options-ordering-panel";
import { ProductOfferPanel } from "@/components/product-offer-panel";
import { AllergenBulkPanel } from "@/components/studio/ai-ui-panels";
import { mergeTags, parseTagsInput } from "@/lib/menu/ai-ui-core";

type ProductDraft = {
  id?: string;
  categoryId: string | null;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  price: string;
  imageUrl: string;
  calories: string;
  sodiumMg: string;
  caffeineMg: string;
  caffeineBasis: "per_100ml" | "per_cup";
  allergens: string;
  tags: string;
  isAvailable: boolean;
  isFeatured: boolean;
};

type AiOperation = "description" | "english" | "category" | "tags" | "allergens" | "price";
type AiAllergens = { allergens: string[]; disclaimerAr: string; disclaimerEn: string };
type AiPrice = { price: number | null; cleanedNameAr: string };

function emptyDraft(categoryId: string | null): ProductDraft {
  return { categoryId, nameAr: "", nameEn: "", descriptionAr: "", descriptionEn: "", price: "", imageUrl: "", calories: "", sodiumMg: "", caffeineMg: "", caffeineBasis: "per_cup", allergens: "", tags: "", isAvailable: true, isFeatured: false };
}

function fromProduct(product: Product): ProductDraft {
  return { id: product.id, categoryId: product.categoryId, nameAr: product.nameAr, nameEn: product.nameEn, descriptionAr: product.descriptionAr, descriptionEn: product.descriptionEn, price: String(product.price), imageUrl: product.imageUrl, calories: product.calories == null ? "" : String(product.calories), sodiumMg: product.sodiumMg == null ? "" : String(product.sodiumMg), caffeineMg: product.caffeineMg == null ? "" : String(product.caffeineMg), caffeineBasis: product.caffeineBasis ?? "per_cup", allergens: product.allergens, tags: (product.tags ?? []).join("، "), isAvailable: product.isAvailable, isFeatured: product.isFeatured };
}

export function StudioMenuWorkspacePage() {
  const { lang } = useLang();
  const { snapshot } = useStudio();
  const flash = useStudioFlash();
  const [query, setQuery] = useState("");
  // Global Studio search arrives as /studio/menu?q=<item>; apply it to the
  // items filter (also when already on this page).
  const searchStr = useRouterState({ select: (state) => state.location.searchStr });
  useEffect(() => {
    const q = new URLSearchParams(searchStr).get("q");
    if (q) setQuery(q);
  }, [searchStr]);
  const [catFilter, setCatFilter] = useState("all");
  const [availabilityFilter, setAvailabilityFilter] = useState<"all" | "available" | "unavailable">("all");
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const [featuredBusy, setFeaturedBusy] = useState(false);
  const [draft, setDraft] = useState<ProductDraft | null>(null);
  const [catDraft, setCatDraft] = useState<{ id?: string; nameAr: string; nameEn: string } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ type: "product" | "category"; id: string } | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState<AiOperation | null>(null);
  const [aiTags, setAiTags] = useState<string[]>([]);
  const [aiAllergens, setAiAllergens] = useState<AiAllergens | null>(null);
  const [aiPrice, setAiPrice] = useState<AiPrice | null>(null);
  // AI feedback lives inside the editor sheet, next to the AI buttons —
  // the page-level Flash renders behind the sheet and failures were silent.
  const [aiError, setAiError] = useState("");
  const [aiNote, setAiNote] = useState("");
  const [menuQaBusy, setMenuQaBusy] = useState(false);
  const [menuQa, setMenuQa] = useState<MenuQaResult | null>(null);
  const [menuQaError, setMenuQaError] = useState("");
  const [reviewOpen, setReviewOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [branchId, setBranchId] = useState(() => snapshot.branches.find((branch) => branch.isActive)?.id ?? snapshot.branches[0]?.id ?? "");
  const [ordering, setOrdering] = useState<MenuOrdering | null>(null);
  const [orderingBusy, setOrderingBusy] = useState(false);

  useEffect(() => {
    let active = true;
    if (!branchId) {
      setOrdering(null);
      return () => { active = false; };
    }
    setOrdering(null);
    getMenuOrdering({ data: { branchId } }).then((result) => {
      if (!active) return;
      if (result.ok) setOrdering(result.data);
      else flash.setError(result.error);
    }).catch((error) => {
      if (active) flash.setError(error instanceof Error ? error.message : (lang === "ar" ? "تعذر تحميل ترتيب القائمة" : "Could not load menu order"));
    });
    return () => { active = false; };
  }, [branchId, flash.setError, lang]);

  const orderedCategories = useMemo(() => {
    if (!ordering) return snapshot.categories;
    const rank = new Map(ordering.categoryIds.map((id, index) => [id, index]));
    return [...snapshot.categories].sort((a, b) => (rank.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b.id) ?? Number.MAX_SAFE_INTEGER));
  }, [snapshot.categories, ordering]);

  const orderedProducts = useMemo(() => {
    if (!ordering) return snapshot.products;
    const categoryRank = new Map(orderedCategories.map((category, index) => [category.id, index]));
    const productRank = new Map<string, number>();
    for (const ids of Object.values(ordering.productIdsByCategory)) ids.forEach((id, index) => productRank.set(id, index));
    return [...snapshot.products].sort((a, b) => {
      const categoryDelta = (categoryRank.get(a.categoryId ?? "") ?? Number.MAX_SAFE_INTEGER) - (categoryRank.get(b.categoryId ?? "") ?? Number.MAX_SAFE_INTEGER);
      if (categoryDelta !== 0) return categoryDelta;
      return (productRank.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (productRank.get(b.id) ?? Number.MAX_SAFE_INTEGER);
    });
  }, [snapshot.products, orderedCategories, ordering]);

  const products = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return orderedProducts.filter((product) => {
      if (catFilter !== "all" && product.categoryId !== catFilter) return false;
      if (availabilityFilter === "available" && !product.isAvailable) return false;
      if (availabilityFilter === "unavailable" && product.isAvailable) return false;
      if (featuredOnly && !product.isFeatured) return false;
      if (!normalized) return true;
      return [product.nameAr, product.nameEn, product.descriptionAr, product.descriptionEn].some((value) => value.toLowerCase().includes(normalized));
    });
  }, [orderedProducts, catFilter, availabilityFilter, featuredOnly, query]);

  async function saveItem() {
    if (!draft) return;
    const price = Number(draft.price);
    const calories = draft.calories === "" ? null : Number(draft.calories);
    const sodiumMg = draft.sodiumMg === "" ? null : Number(draft.sodiumMg);
    const caffeineMg = draft.caffeineMg === "" ? null : Number(draft.caffeineMg);
    if (!draft.nameAr.trim() || !Number.isFinite(price) || price < 0) {
      flash.setError(lang === "ar" ? "الاسم والسعر مطلوبان" : "Name and price are required");
      return;
    }
    if (calories != null && !Number.isFinite(calories)) {
      flash.setError(lang === "ar" ? "السعرات غير صالحة" : "Calories must be a number");
      return;
    }
    if ((sodiumMg != null && (!Number.isFinite(sodiumMg) || sodiumMg < 0)) || (caffeineMg != null && (!Number.isFinite(caffeineMg) || caffeineMg < 0))) {
      flash.setError(lang === "ar" ? "بيانات الإفصاح الغذائي غير صالحة" : "Disclosure values must be non-negative numbers");
      return;
    }
    const saved = await flash.run(() => saveProduct({ data: { id: draft.id, categoryId: draft.categoryId, nameAr: draft.nameAr.trim(), nameEn: draft.nameEn.trim(), descriptionAr: draft.descriptionAr.trim(), descriptionEn: draft.descriptionEn.trim(), price, imageUrl: draft.imageUrl.trim(), calories, sodiumMg, caffeineMg, caffeineBasis: caffeineMg == null ? null : draft.caffeineBasis, allergens: draft.allergens.trim(), tags: parseTagsInput(draft.tags), isAvailable: draft.isAvailable, isFeatured: draft.isFeatured } }));
    if (saved) setDraft(null);
  }

  async function onImage(file: File | null) {
    if (!file || !draft) return;
    setImageBusy(true);
    flash.setError("");
    try {
      setDraft({ ...draft, imageUrl: await compressImageFile(file) });
    } catch (error) {
      flash.setError(error instanceof Error ? error.message : t(copy.state.error, lang));
    } finally {
      setImageBusy(false);
    }
  }

  async function runAi(operation: AiOperation) {
    if (!draft || aiBusy) return;
    if (!draft.nameAr.trim()) {
      setAiError(lang === "ar" ? "اكتب اسم الصنف أولاً ثم اطلب اقتراح الذكاء." : "Enter the item name first, then ask the AI.");
      return;
    }
    setAiBusy(operation);
    setAiTags([]);
    setAiAllergens(null);
    setAiPrice(null);
    setAiError("");
    setAiNote("");
    try {
      const result = await generateMenuAi({ data: { operation, nameAr: draft.nameAr.trim(), nameEn: draft.nameEn.trim() || undefined, descriptionAr: draft.descriptionAr.trim() || undefined, descriptionEn: draft.descriptionEn.trim() || undefined, categoryId: draft.categoryId, categoryOptions: snapshot.categories.map((category) => ({ id: category.id, nameAr: category.nameAr, nameEn: category.nameEn })) } });
      if (!result.ok) {
        setAiError(lang === "ar"
          ? `${result.error}. لم يتغير شيء في المسودة — يمكنك الكتابة يدوياً أو المحاولة بعد قليل.`
          : `The AI assistant could not run: ${result.error}. Nothing in the draft changed — write manually or try again shortly.`);
        return;
      }
      const value = result.data;
      if (value.operation === "description") setDraft((current) => current ? { ...current, descriptionAr: value.descriptionAr } : current);
      if (value.operation === "english") setDraft((current) => current ? { ...current, nameEn: value.nameEn, descriptionEn: value.descriptionEn } : current);
      if (value.operation === "category") setDraft((current) => current ? { ...current, categoryId: value.categoryId } : current);
      if (value.operation === "tags") setAiTags(value.tags);
      if (value.operation === "allergens") setAiAllergens({ allergens: value.allergens, disclaimerAr: value.disclaimerAr, disclaimerEn: value.disclaimerEn });
      if (value.operation === "price") setAiPrice({ price: value.price, cleanedNameAr: value.cleanedNameAr });
      if (value.operation === "description" || value.operation === "english" || value.operation === "category") {
        setAiNote(lang === "ar" ? "طُبّق الاقتراح على المسودة فقط — لم يُحفظ بعد. راجعه ثم اضغط حفظ، أو عدّله يدوياً." : "Applied to the draft only — not saved yet. Review it, then save or edit manually.");
      }
    } catch {
      setAiError(lang === "ar" ? "تعذر الاتصال بمساعد الذكاء الآن. لم يتغير شيء في المسودة — يمكنك الكتابة يدوياً أو المحاولة بعد قليل." : "The AI assistant could not be reached. Nothing in the draft changed — write manually or try again shortly.");
    } finally {
      setAiBusy(null);
    }
  }

  function applyAiPrice() {
    if (!draft || !aiPrice) return;
    setDraft({ ...draft, nameAr: aiPrice.cleanedNameAr || draft.nameAr, price: aiPrice.price == null ? draft.price : String(aiPrice.price) });
  }

  function applyAiAllergens() {
    if (!draft || !aiAllergens?.allergens.length) return;
    const existing = draft.allergens.split(/[،,;]+/).map((value) => value.trim()).filter(Boolean);
    setDraft({ ...draft, allergens: [...new Set([...existing, ...aiAllergens.allergens])].join("، ") });
  }

  // Deterministic completion checklist computed from the saved snapshot.
  // It opens instantly and never depends on the AI assistant being available.
  const completion = useMemo(() => {
    const items = snapshot.products;
    const missing = (predicate: (product: Product) => boolean) => items.filter(predicate);
    return {
      total: items.length,
      noImage: missing((product) => !product.imageUrl?.trim()),
      noPrice: missing((product) => !(product.price > 0)),
      noDescription: missing((product) => !product.descriptionAr?.trim()),
      noCategory: missing((product) => !product.categoryId),
      unavailable: missing((product) => !product.isAvailable),
      featured: items.filter((product) => product.isFeatured),
      featuredIssues: items.filter(
        (product) => product.isFeatured && (!product.isAvailable || !product.imageUrl?.trim()),
      ),
    };
  }, [snapshot.products]);

  function reviewMenu() {
    setMenuQa(null);
    setMenuQaError("");
    setReviewOpen(true);
  }

  async function runAiReview() {
    if (menuQaBusy) return;
    setMenuQaBusy(true);
    setMenuQaError("");
    try {
      const result = await runMenuQa();
      if (!result.ok) setMenuQaError(result.error);
      else setMenuQa(result.data);
    } catch (error) {
      setMenuQaError(error instanceof Error ? error.message : t(copy.state.error, lang));
    } finally {
      setMenuQaBusy(false);
    }
  }

  const addProduct = () => { setAiOpen(false); setAiError(""); setAiNote(""); setAiTags([]); setAiAllergens(null); setAiPrice(null); setDraft(emptyDraft(catFilter === "all" ? orderedCategories[0]?.id ?? null : catFilter)); };
  const addCategory = () => setCatDraft({ nameAr: "", nameEn: "" });
  const editCategory = () => {
    const category = orderedCategories.find((item) => item.id === catFilter);
    if (category) setCatDraft({ id: category.id, nameAr: category.nameAr, nameEn: category.nameEn });
  };

  async function moveCategory(id: string, direction: "up" | "down") {
    if (!branchId || orderingBusy) return;
    setOrderingBusy(true);
    flash.setError("");
    try {
      const result = await reorderMenu({ data: { branchId, type: "category", id, direction } });
      if (!result.ok) {
        flash.setError(result.error);
        return;
      }
      setOrdering(result.data);
      flash.setOk(true);
    } catch (error) {
      flash.setError(error instanceof Error ? error.message : (lang === "ar" ? "تعذر حفظ ترتيب القائمة" : "Could not save menu order"));
    } finally {
      setOrderingBusy(false);
    }
  }

  async function moveProduct(id: string, categoryId: string, direction: "up" | "down") {
    if (!branchId || orderingBusy) return;
    setOrderingBusy(true);
    flash.setError("");
    try {
      const result = await reorderMenu({ data: { branchId, type: "product", id, categoryId, direction } });
      if (!result.ok) {
        flash.setError(result.error);
        return;
      }
      setOrdering(result.data);
      flash.setOk(true);
    } catch (error) {
      flash.setError(error instanceof Error ? error.message : (lang === "ar" ? "تعذر حفظ ترتيب القائمة" : "Could not save menu order"));
    } finally {
      setOrderingBusy(false);
    }
  }

  async function toggleFeatured(product: Product, value: boolean) {
    if (featuredBusy) return;
    setFeaturedBusy(true);
    try {
      await flash.run(() => toggleProduct({ data: { id: product.id, field: "isFeatured", value } }));
    } finally {
      setFeaturedBusy(false);
    }
  }

  async function moveFeatured(id: string, direction: "up" | "down") {
    if (featuredBusy) return;
    const ids = sortFeaturedProducts(orderedProducts).map((product) => product.id);
    const index = ids.indexOf(id);
    const target = direction === "up" ? index - 1 : index + 1;
    if (index < 0 || target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    setFeaturedBusy(true);
    try {
      await flash.run(() => reorderFeatured({ data: { productIds: ids } }));
    } finally {
      setFeaturedBusy(false);
    }
  }

  const featuredCount = snapshot.products.filter((product) => product.isFeatured).length;
  const draftFeaturedPosition = draft?.id ? featuredPosition(orderedProducts, draft.id) : null;
  const draftFeaturedBlocked = Boolean(
    draft && !draft.isFeatured && featuredCount >= MAX_FEATURED_ITEMS,
  );

  return (
    <div className="grid gap-5">
      <AllergenBulkPanel />
      <StudioMenuWorkspace
        lang={lang}
        snapshot={snapshot}
        products={products}
        categories={orderedCategories}
        branchId={branchId}
        canReorder={snapshot.role === "owner" || snapshot.role === "admin" || snapshot.role === "editor"}
        orderingBusy={orderingBusy}
        query={query}
        catFilter={catFilter}
        availabilityFilter={availabilityFilter}
        menuQaBusy={false}
        onQueryChange={setQuery}
        onCategoryChange={setCatFilter}
        onAvailabilityChange={setAvailabilityFilter}
        onAddProduct={addProduct}
        onAddCategory={addCategory}
        onReviewMenu={reviewMenu}
        onEditProduct={(product) => { setAiOpen(false); setAiError(""); setAiNote(""); setAiTags([]); setAiAllergens(null); setAiPrice(null); setDraft(fromProduct(product)); }}
        onToggleAvailability={(product) => void flash.run(() => toggleProduct({ data: { id: product.id, field: "isAvailable", value: !product.isAvailable } }))}
        onEditCategory={editCategory}
        onDeleteCategory={() => { if (catFilter !== "all") setPendingDelete({ type: "category", id: catFilter }); }}
        onBranchChange={(value) => { setBranchId(value); setCatFilter("all"); }}
        onMoveCategory={(id, direction) => void moveCategory(id, direction)}
        onMoveProduct={(id, categoryId, direction) => void moveProduct(id, categoryId, direction)}
        orderedProducts={orderedProducts}
        featuredOnly={featuredOnly}
        featuredBusy={featuredBusy}
        onFeaturedOnlyChange={setFeaturedOnly}
        onToggleFeatured={(product, value) => void toggleFeatured(product, value)}
        onMoveFeatured={(id, direction) => void moveFeatured(id, direction)}
      />
      <Flash error={flash.error} ok={flash.ok} />

      {draft ? (
        <Sheet title={draft.id ? (lang === "ar" ? "تعديل صنف" : "Edit item") : t(copy.studio.addProduct, lang)} onClose={() => setDraft(null)}>
          <div className="grid gap-3">
            <Field label={t(copy.studio.nameAr, lang)}><Input value={draft.nameAr} onChange={(event) => setDraft({ ...draft, nameAr: event.target.value })} /></Field>
            <div className="grid grid-cols-2 gap-2"><Field label={t(copy.studio.price, lang)}><Input inputMode="decimal" value={draft.price} onChange={(event) => setDraft({ ...draft, price: event.target.value })} /></Field><Field label={t(copy.studio.calories, lang)}><Input inputMode="numeric" value={draft.calories} onChange={(event) => setDraft({ ...draft, calories: event.target.value })} /></Field></div>
            <Field label={t(copy.studio.nameEn, lang)}><Input value={draft.nameEn} onChange={(event) => setDraft({ ...draft, nameEn: event.target.value })} /></Field>
            <Field label={t(copy.studio.categories, lang)}><select className="h-11 w-full rounded-md border border-line bg-paper px-3 text-sm" value={draft.categoryId ?? ""} onChange={(event) => setDraft({ ...draft, categoryId: event.target.value || null })}><option value="">{lang === "ar" ? "بدون تصنيف" : "No category"}</option>{snapshot.categories.map((category) => <option key={category.id} value={category.id}>{lang === "ar" ? category.nameAr : category.nameEn || category.nameAr}</option>)}</select></Field>
            <div className="grid gap-3 rounded-xl border border-line bg-sand/50 p-3"><div><p className="text-sm font-medium">{lang === "ar" ? "الإفصاح الغذائي السعودي" : "Saudi food disclosure"}</p><p className="mt-1 text-xs leading-5 text-muted">{lang === "ar" ? "أدخل القيم الموثقة فقط. لا تُنشئ Menuun قيماً غذائية تلقائياً." : "Enter verified values only. Menuun never invents nutrition values."}</p></div><div className="grid grid-cols-2 gap-2"><Field label={lang === "ar" ? "الصوديوم (ملغ)" : "Sodium (mg)"}><Input inputMode="decimal" value={draft.sodiumMg} onChange={(event) => setDraft({ ...draft, sodiumMg: event.target.value })} /></Field><Field label={lang === "ar" ? "الكافيين (ملغ)" : "Caffeine (mg)"}><Input inputMode="decimal" value={draft.caffeineMg} onChange={(event) => setDraft({ ...draft, caffeineMg: event.target.value })} /></Field></div><label className="grid gap-1 text-sm"><span>{lang === "ar" ? "أساس قياس الكافيين" : "Caffeine basis"}</span><select className="h-11 rounded-xl border border-line bg-paper px-3 text-sm" value={draft.caffeineBasis} onChange={(event) => setDraft({ ...draft, caffeineBasis: event.target.value as ProductDraft["caffeineBasis"] })}><option value="per_cup">{lang === "ar" ? "لكل كوب" : "Per cup"}</option><option value="per_100ml">{lang === "ar" ? "لكل 100 مل" : "Per 100 ml"}</option></select></label></div>
            <Field label={t(copy.studio.descAr, lang)}><Textarea value={draft.descriptionAr} onChange={(event) => setDraft({ ...draft, descriptionAr: event.target.value })} /></Field>
            <Field label={t(copy.studio.descEn, lang)}><Textarea value={draft.descriptionEn} onChange={(event) => setDraft({ ...draft, descriptionEn: event.target.value })} /></Field>
            <Field label={t(copy.studio.allergens, lang)}><Input value={draft.allergens} onChange={(event) => setDraft({ ...draft, allergens: event.target.value })} /></Field>
            <Field label={lang === "ar" ? "الوسوم (تفصلها فاصلة، وتُحفظ مع الصنف)" : "Tags (comma-separated, saved with the item)"}><Input value={draft.tags} placeholder={lang === "ar" ? "مثال: حار، بدون سكر" : "e.g. spicy, sugar-free"} onChange={(event) => setDraft({ ...draft, tags: event.target.value })} /></Field>
            <details open={aiOpen} onToggle={(event) => setAiOpen((event.target as HTMLDetailsElement).open)} className="rounded-xl border border-line bg-sand/50 p-3">
              <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium"><Sparkles className="size-4 text-accent" /><span>{lang === "ar" ? "مساعد الذكاء الاصطناعي (اختياري)" : "AI Assist (optional)"}</span></summary>
              <p className="mb-3 text-xs text-muted">{lang === "ar" ? "الاقتراحات تُطبّق على المسودة فقط ولا تحفظ تلقائياً." : "Suggestions apply to the draft only and never save automatically."}</p>
              {aiError ? <p role="alert" className="mb-3 rounded-lg border border-bad/40 bg-bad/10 p-3 text-sm leading-6 text-bad">{aiError}</p> : null}
              {aiNote ? <p role="status" className="mb-3 rounded-lg border border-line bg-paper p-3 text-sm leading-6">{aiNote}</p> : null}
              <div className="grid gap-2 sm:grid-cols-2">
                {(["description", "english", "category", "tags", "allergens", "price"] as AiOperation[]).map((operation) => {
                  const labels: Record<AiOperation, string> = { description: lang === "ar" ? "وصف عربي" : "Arabic description", english: lang === "ar" ? "إنشاء الإنجليزية" : "Generate English", category: lang === "ar" ? "اقتراح التصنيف" : "Suggest category", tags: lang === "ar" ? "اقتراح الوسوم" : "Suggest tags", allergens: lang === "ar" ? "اقتراح الحساسية" : "Suggest allergens", price: lang === "ar" ? "استخراج الاسم والسعر" : "Extract name & price" };
                  return <Button key={operation} type="button" variant="outline" className="min-h-11" disabled={aiBusy !== null} onClick={() => void runAi(operation)}><Sparkles className="size-4" />{aiBusy === operation ? t(copy.state.loading, lang) : labels[operation]}</Button>;
                })}
              </div>
              {aiPrice ? <div className="mt-3 rounded-lg border border-line bg-paper p-3 text-sm"><p className="font-medium">{lang === "ar" ? "الاسم والسعر المستخرجان" : "Extracted name and price"}</p><p className="mt-2">{aiPrice.cleanedNameAr}</p><p className="mt-1">{aiPrice.price == null ? (lang === "ar" ? "السعر غير موجود" : "Price not found") : formatSar(aiPrice.price, lang)}</p><Button type="button" size="sm" className="mt-3 min-h-11" onClick={applyAiPrice}>{lang === "ar" ? "تطبيق على المسودة" : "Apply to draft"}</Button></div> : null}
              {aiTags.length > 0 ? <div className="mt-3 rounded-lg border border-line bg-paper p-3"><p className="mb-2 text-xs font-medium">{lang === "ar" ? "الوسوم المقترحة" : "Suggested tags"}</p><div className="flex flex-wrap gap-2">{aiTags.map((tag) => <span key={tag} className="rounded-full bg-sand px-2.5 py-1 text-xs">{tag}</span>)}</div><Button type="button" size="sm" className="mt-3 min-h-11" onClick={() => { setDraft((current) => current ? { ...current, tags: mergeTags(parseTagsInput(current.tags), aiTags).join("، ") } : current); setAiNote(lang === "ar" ? "أُضيفت الوسوم إلى حقل الوسوم في المسودة — تُحفظ فعلياً عند ضغط حفظ." : "Tags added to the draft tags field — they are saved when you press Save."); }}>{lang === "ar" ? "إضافة إلى حقل الوسوم" : "Add to tags field"}</Button></div> : null}
              {aiAllergens ? <div className="mt-3 rounded-lg border border-line bg-paper p-3"><p className="mb-2 text-xs font-medium">{lang === "ar" ? "الحساسية المحتملة" : "Potential allergens"}</p>{aiAllergens.allergens.length ? <><div className="flex flex-wrap gap-2">{aiAllergens.allergens.map((allergen) => <span key={allergen} className="rounded-full bg-sand px-2.5 py-1 text-xs">{allergen}</span>)}</div><Button type="button" size="sm" className="mt-3 min-h-11" onClick={applyAiAllergens}>{lang === "ar" ? "إضافة إلى حقل الحساسية" : "Apply to allergen field"}</Button></> : <p className="text-xs text-muted">{lang === "ar" ? "لا توجد معلومات صريحة كافية لاقتراح حساسية." : "There is not enough explicit information to suggest allergens."}</p>}<p className="mt-3 text-[11px] leading-5 text-muted">{lang === "ar" ? aiAllergens.disclaimerAr : aiAllergens.disclaimerEn}</p></div> : null}
            </details>
            {draft.id ? <ProductOptionsOrderingPanel productId={draft.id} lang={lang} disabled={flash.busy || orderingBusy} /> : null}
            {draft.id ? <ProductOfferPanel productId={draft.id} lang={lang} disabled={flash.busy || orderingBusy} /> : null}
            <Field label={t(copy.studio.imageUrl, lang)}><Input value={draft.imageUrl.startsWith("data:") ? "" : draft.imageUrl} placeholder="https://..." onChange={(event) => setDraft({ ...draft, imageUrl: event.target.value })} /></Field>
            <label className="inline-flex h-11 cursor-pointer items-center justify-center rounded-md border border-line text-sm">{imageBusy ? t(copy.state.loading, lang) : t(copy.studio.uploadImage, lang)}<input type="file" accept="image/*" className="sr-only" onChange={(event) => void onImage(event.target.files?.[0] ?? null)} /></label>
            {draft.imageUrl ? <img src={draft.imageUrl} alt="" className="h-32 w-full rounded-md object-cover" /> : null}
            <label className="flex h-11 items-center gap-2 text-sm"><input type="checkbox" checked={draft.isAvailable} onChange={(event) => setDraft({ ...draft, isAvailable: event.target.checked })} />{t(copy.studio.available, lang)}</label>
            <div className="grid gap-1 rounded-xl border border-line bg-sand/40 p-3">
              <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
                <input type="checkbox" checked={draft.isFeatured} disabled={draftFeaturedBlocked} onChange={(event) => setDraft({ ...draft, isFeatured: event.target.checked })} />
                {lang === "ar" ? "في اختياراتنا — يظهر في أعلى المنيو" : "In Our picks — shown at the top of the menu"}
              </label>
              <p className="text-xs leading-5 text-muted">
                {draft.isFeatured && draftFeaturedPosition
                  ? lang === "ar"
                    ? `الموضع ${draftFeaturedPosition} من ${featuredCount} في اختياراتنا${draftFeaturedPosition > MAX_FEATURED_ITEMS ? " — خارج الستة الظاهرة للضيف" : ""}. رتّبه من قسم اختياراتنا في صفحة القائمة.`
                    : `Position ${draftFeaturedPosition} of ${featuredCount} in Our picks${draftFeaturedPosition > MAX_FEATURED_ITEMS ? " — outside the six guests see" : ""}. Reorder it from the Our picks section on the menu page.`
                  : draftFeaturedBlocked
                    ? lang === "ar"
                      ? `وصلت للحد (${MAX_FEATURED_ITEMS}) — أزل صنفاً من قسم اختياراتنا أولاً.`
                      : `Limit reached (${MAX_FEATURED_ITEMS}) — remove an item from Our picks first.`
                    : lang === "ar"
                      ? `يُضاف آخراً في اختياراتنا (${featuredCount}/${MAX_FEATURED_ITEMS})، ويمكنك إعادة ترتيبه من قسم اختياراتنا.`
                      : `Added last in Our picks (${featuredCount}/${MAX_FEATURED_ITEMS}); reorder it from the Our picks section.`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2"><Button type="button" disabled={flash.busy || aiBusy !== null} onClick={() => void saveItem()}>{flash.busy ? t(copy.state.loading, lang) : t(copy.studio.save, lang)}</Button>{draft.id ? <Button type="button" variant="danger" onClick={() => setPendingDelete({ type: "product", id: draft.id! })}>{t(copy.studio.delete, lang)}</Button> : null}<Button type="button" variant="ghost" onClick={() => setDraft(null)}>{t(copy.studio.cancel, lang)}</Button></div>
          </div>
        </Sheet>
      ) : null}

      {catDraft ? <Sheet title={catDraft.id ? (lang === "ar" ? "تعديل تصنيف" : "Edit category") : t(copy.studio.addCategory, lang)} onClose={() => setCatDraft(null)}><div className="grid gap-3"><Field label={t(copy.studio.nameAr, lang)}><Input value={catDraft.nameAr} onChange={(event) => setCatDraft({ ...catDraft, nameAr: event.target.value })} /></Field><Field label={t(copy.studio.nameEn, lang)}><Input value={catDraft.nameEn} onChange={(event) => setCatDraft({ ...catDraft, nameEn: event.target.value })} /></Field><Button type="button" disabled={flash.busy || !catDraft.nameAr.trim()} onClick={async () => { const ok = await flash.run(() => saveCategory({ data: { id: catDraft.id, nameAr: catDraft.nameAr.trim(), nameEn: catDraft.nameEn.trim() } })); if (ok) setCatDraft(null); }}>{t(copy.studio.save, lang)}</Button></div></Sheet> : null}

      {pendingDelete ? <Sheet title={t(copy.studio.confirmDelete, lang)} onClose={() => setPendingDelete(null)}><div className="flex flex-wrap gap-2"><Button type="button" variant="danger" disabled={flash.busy} onClick={async () => { const ok = await flash.run(() => pendingDelete.type === "product" ? deleteProduct({ data: { id: pendingDelete.id } }) : deleteCategory({ data: { id: pendingDelete.id } })); if (ok) { setPendingDelete(null); setDraft(null); if (pendingDelete.type === "category") setCatFilter("all"); } }}>{t(copy.studio.yesDelete, lang)}</Button><Button type="button" variant="outline" onClick={() => setPendingDelete(null)}>{t(copy.studio.cancel, lang)}</Button></div></Sheet> : null}

      {reviewOpen ? <Sheet title={lang === "ar" ? "مراجعة وإكمال القائمة" : "Menu review & completion"} onClose={() => setReviewOpen(false)}><div className="grid gap-4">
        <section aria-label={lang === "ar" ? "قائمة الإكمال" : "Completion checklist"} className="grid gap-2">
          <p className="text-sm leading-6 text-muted">{lang === "ar" ? `فحص فوري من بيانات قائمتك المحفوظة (${completion.total} صنفاً) — يعمل دائماً دون ذكاء اصطناعي.` : `Instant check of your saved menu data (${completion.total} items) — always works without AI.`}</p>
          {completion.total === 0 ? <div className="rounded-xl border border-line p-4 text-sm">{lang === "ar" ? "لا توجد أصناف بعد. أضف أول صنف باسم وسعر، ثم عد هنا لمتابعة الإكمال." : "No items yet. Add your first item with a name and price, then come back to track completion."}</div> : null}
          <div className="rounded-xl border border-line p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-medium">{lang === "ar" ? "اختياراتنا" : "Our picks"}</p>
              <span className={completion.featured.length > 0 && completion.featured.length <= MAX_FEATURED_ITEMS && completion.featuredIssues.length === 0 ? "rounded-full bg-good/10 px-2.5 py-1 text-xs font-medium text-good" : "rounded-full bg-warn/15 px-2.5 py-1 text-xs font-medium"}>
                {completion.featured.length}/{MAX_FEATURED_ITEMS}
              </span>
            </div>
            <p className="mt-1 text-xs leading-5 text-muted">
              {completion.featured.length === 0
                ? lang === "ar" ? "لا أصناف مختارة — قسم اختياراتنا مخفي عن الضيف. اختر حتى 6 من قسم اختياراتنا في صفحة القائمة." : "No picks yet — the section is hidden from guests. Choose up to 6 from the Our picks section."
                : completion.featured.length > MAX_FEATURED_ITEMS
                  ? lang === "ar" ? `فوق الحد: يرى الضيف أول ${MAX_FEATURED_ITEMS} متاحة فقط. أزل الزائد أو رتّبه من قسم اختياراتنا.` : `Over the limit: guests see only the first ${MAX_FEATURED_ITEMS} available. Remove or reorder extras.`
                  : completion.featuredIssues.length > 0
                    ? lang === "ar" ? "بعض المختارة نافدة أو بلا صورة — النافد يختفي من القسم حتى يعود متاحاً." : "Some picks are sold out or missing an image — sold-out picks leave the section until available."
                    : lang === "ar" ? "مكتمل — تظهر للضيف بالترتيب الذي اخترته." : "Complete — shown to guests in your chosen order."}
            </p>
            {completion.featuredIssues.length > 0 ? <div className="mt-2 flex flex-wrap gap-2">{completion.featuredIssues.map((product) => <button key={product.id} type="button" className="inline-flex min-h-11 items-center rounded-lg border border-line px-3 text-sm hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => { setReviewOpen(false); setAiOpen(false); setDraft(fromProduct(product)); }}>{lang === "ar" ? product.nameAr : product.nameEn || product.nameAr}{!product.isAvailable ? (lang === "ar" ? " · نافد" : " · sold out") : ""}{!product.imageUrl?.trim() ? (lang === "ar" ? " · بلا صورة" : " · no image") : ""}</button>)}</div> : null}
          </div>
          {([
            { key: "noImage", items: completion.noImage, ar: "بلا صورة", en: "Missing image" },
            { key: "noPrice", items: completion.noPrice, ar: "بلا سعر", en: "Missing price" },
            { key: "noDescription", items: completion.noDescription, ar: "بلا وصف عربي", en: "Missing Arabic description" },
            { key: "noCategory", items: completion.noCategory, ar: "بلا تصنيف", en: "No category" },
            { key: "unavailable", items: completion.unavailable, ar: "غير متاح حالياً", en: "Currently unavailable" },
          ] as const).map((row) => (
            <div key={row.key} className="rounded-xl border border-line p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium">{lang === "ar" ? row.ar : row.en}</p>
                <span className={row.items.length === 0 ? "rounded-full bg-good/10 px-2.5 py-1 text-xs font-medium text-good" : "rounded-full bg-warn/15 px-2.5 py-1 text-xs font-medium"}>{row.items.length === 0 ? (lang === "ar" ? "مكتمل" : "Complete") : lang === "ar" ? `${row.items.length} من ${completion.total}` : `${row.items.length} of ${completion.total}`}</span>
              </div>
              {row.items.length > 0 ? <div className="mt-2 flex flex-wrap gap-2">{row.items.slice(0, 12).map((product) => <button key={product.id} type="button" className="inline-flex min-h-11 items-center rounded-lg border border-line px-3 text-sm hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => { setReviewOpen(false); setAiOpen(false); setDraft(fromProduct(product)); }}>{lang === "ar" ? product.nameAr : product.nameEn || product.nameAr}</button>)}{row.items.length > 12 ? <span className="inline-flex min-h-11 items-center px-1 text-xs text-muted">{lang === "ar" ? `و${row.items.length - 12} أخرى` : `and ${row.items.length - 12} more`}</span> : null}</div> : null}
            </div>
          ))}
        </section>
        <section className="grid gap-3 border-t border-line pt-4" aria-label={lang === "ar" ? "تحليل الذكاء الاصطناعي" : "AI analysis"}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold">{lang === "ar" ? "تحليل أعمق بالذكاء الاصطناعي (اختياري)" : "Deeper AI analysis (optional)"}</p>
            <Button type="button" variant="outline" className="min-h-11" disabled={menuQaBusy} onClick={() => void runAiReview()}>{menuQaBusy ? t(copy.state.loading, lang) : lang === "ar" ? "تشغيل التحليل" : "Run analysis"}</Button>
          </div>
          {menuQaError ? <p role="alert" className="rounded-xl border border-line bg-sand/40 p-3 text-sm leading-6">{lang === "ar" ? "تعذر تشغيل مساعد الذكاء الاصطناعي الآن. قائمة الإكمال أعلاه محدثة من بياناتك ويمكنك العمل عليها مباشرة." : "The AI assistant could not run right now. The completion checklist above is up to date from your data and you can act on it directly."}</p> : null}
          {menuQa ? <div className="grid gap-4"><div className="rounded-xl border border-line bg-sand/50 p-4"><div className="flex items-end justify-between gap-3"><div><p className="text-xs text-muted">{lang === "ar" ? "درجة الجودة" : "Quality score"}</p><p className="font-display text-4xl font-semibold">{menuQa.score}<span className="text-base text-muted">{lang === "ar" ? " من 100" : "/100"}</span></p></div><p className="text-xs text-muted">{menuQa.analyzedProducts} {lang === "ar" ? "صنفاً تم تحليله" : "products analyzed"}</p></div><p className="mt-3 text-sm leading-6">{lang === "ar" ? menuQa.summaryAr : menuQa.summaryEn}</p></div>{menuQa.issues.length === 0 ? <div className="rounded-xl border border-line p-4 text-sm">{lang === "ar" ? "لم تُكتشف مشكلات تستحق العرض في هذه المراجعة." : "No issues worth surfacing were found in this audit."}</div> : <div className="grid gap-3">{menuQa.issues.map((issue, index) => <article key={`${issue.key}-${index}`} className="rounded-xl border border-line p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-medium">{lang === "ar" ? issue.titleAr : issue.titleEn}</h2><span className="rounded-full bg-sand px-2.5 py-1 text-[11px]">{lang === "en" ? issue.severity : issue.severity === "high" ? "عالية" : issue.severity === "medium" ? "متوسطة" : "منخفضة"}</span></div>{issue.productNameAr ? <p className="mt-1 text-xs text-accent">{issue.productNameAr}</p> : null}<p className="mt-2 text-sm leading-6">{lang === "ar" ? issue.detailsAr : issue.detailsEn}</p><p className="mt-2 text-xs leading-5 text-muted">{lang === "ar" ? "الإجراء المقترح: " : "Recommended action: "}{lang === "ar" ? issue.recommendationAr : issue.recommendationEn}</p></article>)}</div>}<p className="text-[11px] leading-5 text-muted">{lang === "ar" ? "هذه مراجعة جودة محتوى مبنية على بيانات القائمة المحفوظة وليست شهادة سلامة غذائية." : "This is a content-quality review of saved menu data, not a food-safety certification."}</p></div> : null}
        </section>
      </div></Sheet> : null}
    </div>
  );
}
