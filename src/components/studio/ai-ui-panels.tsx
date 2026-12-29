// AI UI panels (batches ب+ج, 2026-12-29): menu-from-photo hero, weekly
// actions, bulk allergen confirmation, upsell approval, messy-order
// intake and rating-reply drafts. Every panel is draft-first: nothing is
// saved, sent or published without an explicit human action, and every
// failure is shown in Arabic next to the control that caused it.

import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowUpLeft, Camera, Check, ClipboardCopy, MessageSquareText, ShieldCheck, Sparkles, TrendingUp, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLang } from "@/lib/lang";
import { useStudio } from "@/lib/menu/studio";
import { confirmAllergens, draftRatingReply, suggestAllergensBulk, type AllergenSuggestion } from "@/lib/menu/ai-ui";
import { buildUpsellSeeds, buildWeeklyActions, parseMessyOrder, ratingReplyDraft, type MessyOrderLine } from "@/lib/menu/ai-ui-core";
import { approveUpsell, dismissUpsell, getUpsellInsights, getUpsellMeasurement, type UpsellCandidate } from "@/lib/menu/upsell";
import { managedSetupWhatsAppUrl } from "@/lib/menu/managed-setup";
import { formatSar } from "@/lib/utils";
import type { OwnerAnalytics } from "@/lib/menu/types";

function PanelError({ message }: { message: string }) {
  if (!message) return null;
  return <p role="alert" className="rounded-xl border border-bad/40 bg-bad/10 p-3 text-sm leading-6 text-bad">{message}</p>;
}

// ------------------------------------------------- menu from photo -------

export function MenuFromPhotoHero({ embedded = false }: { embedded?: boolean }) {
  const { lang } = useLang();
  const ar = lang === "ar";
  const steps = ar
    ? ["صوّر منيوك الورقي أو ارفع PDF", "راجع المسودة والأسعار صنفاً صنفاً", "احفظ وانشر متى ما جهزت"]
    : ["Photograph your paper menu or upload a PDF", "Review the draft and prices item by item", "Save and publish when ready"];
  return (
    <section aria-labelledby="menu-from-photo-title" className="grid gap-4 rounded-2xl border border-accent/40 bg-accent/5 p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground"><Camera className="size-5" aria-hidden /></span>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-accent">{ar ? "منيو من صورة" : "Menu from a photo"}</p>
          <h2 id="menu-from-photo-title" className="mt-1 text-xl font-semibold">{ar ? "صوّر منيوك الورقي، يصير مسودة منيو رقمي عربي/إنجليزي" : "Photograph your paper menu, get a bilingual digital-menu draft"}</h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
            {ar
              ? "بدل إدخال كل صنف يدوياً: ارفع صورة أو PDF وسيستخرج النظام الأصناف والتصنيفات والأسعار في مسودة تراجعها قبل أي حفظ. لا يُنشر شيء تلقائياً — وراجع الأسعار خصوصاً، فالاستخراج قد يخطئ في رقم."
              : "Instead of typing every item: upload a photo or PDF and the system extracts items, categories and prices into a draft you review before anything is saved. Nothing is published automatically — check prices especially, extraction can misread a digit."}
          </p>
        </div>
      </div>
      <ol className="grid gap-2 sm:grid-cols-3">
        {steps.map((step, index) => (
          <li key={step} className="flex items-center gap-2 rounded-xl border border-line bg-paper px-3 py-2 text-sm">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-sand text-xs font-semibold tabular">{index + 1}</span>{step}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        {!embedded ? <Button asChild className="min-h-11"><Link to="/studio/import"><Camera className="size-4" aria-hidden />{ar ? "ابدأ بصورة منيوك" : "Start with a photo"}</Link></Button> : null}
        <a href={managedSetupWhatsAppUrl(ar ? "ar" : "en")} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-md border border-line bg-paper px-4 text-sm font-medium text-ink hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {ar ? "أو نجهّزه عنك — اطلب عرضاً" : "Or we set it up for you — request a quote"}
        </a>
      </div>
    </section>
  );
}

// ------------------------------------------------- weekly actions --------

export function WeeklyActionsPanel({ analytics, averageRating, feedbackCount }: { analytics: OwnerAnalytics | null; averageRating?: number | null; feedbackCount?: number }) {
  const { lang } = useLang();
  const { snapshot } = useStudio();
  const ar = lang === "ar";
  const actions = useMemo(() => buildWeeklyActions({
    products: snapshot.products,
    topProducts: analytics?.topProducts,
    visits: analytics?.visits,
    whatsappClicks: analytics?.whatsappClicks,
    averageRating,
    feedbackCount,
  }), [snapshot.products, analytics, averageRating, feedbackCount]);
  return (
    <section aria-labelledby="weekly-actions-title" className="grid gap-3">
      <div>
        <h2 id="weekly-actions-title" className="text-lg font-semibold">{ar ? "3 إجراءات هذا الأسبوع" : "3 actions this week"}</h2>
        <p className="mt-1 text-sm text-muted">{ar ? "حتى 3 إجراءات من بيانات قائمتك وأدائك الحالية فقط، وكل إجراء مع دليله. لا تنفيذ تلقائي." : "Up to 3 actions from your current menu and performance data only, each with its evidence. Nothing runs automatically."}</p>
      </div>
      {actions.length === 0 ? (
        <p className="rounded-xl border border-line bg-paper p-4 text-sm leading-6 text-muted">{ar ? "لا إجراء محدد تدعمه البيانات الآن — قائمتك مكتملة في الفحوصات الحالية. لن نخترع نصيحة بلا دليل." : "No concrete action is supported by the data right now — your menu passes the current checks. We will not invent advice without evidence."}</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-3">
          {actions.map((action, index) => (
            <article key={action.key} className="grid content-start gap-2 rounded-2xl border border-line bg-paper p-4">
              <span className="grid size-7 place-items-center rounded-full bg-sand text-xs font-semibold tabular" aria-hidden>{index + 1}</span>
              <h3 className="font-medium">{ar ? action.titleAr : action.titleEn}</h3>
              <p className="text-sm leading-6 text-muted">{ar ? action.evidenceAr : action.evidenceEn}</p>
              <Link to={action.href as never} className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {ar ? "افتح مكان التنفيذ" : "Open where to act"}<ArrowUpLeft className="size-4" aria-hidden />
              </Link>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

// ------------------------------------------------- bulk allergens --------

type SuggestionState = AllergenSuggestion & { checked: boolean; edited: string };

export function AllergenBulkPanel() {
  const { lang } = useLang();
  const { snapshot, reload } = useStudio();
  const ar = lang === "ar";
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [items, setItems] = useState<SuggestionState[] | null>(null);
  const missing = snapshot.products.filter((p) => !p.allergens.trim()).length;
  const canConfirm = snapshot.role === "owner" || snapshot.role === "admin";
  const checkedCount = items?.filter((item) => item.checked && item.edited.trim()).length ?? 0;

  async function suggest() {
    if (busy) return;
    setBusy(true); setError(""); setNote("");
    try {
      const result = await suggestAllergensBulk();
      if (!result.ok) { setError(ar ? `تعذر اقتراح الحساسية: ${result.error}` : result.error); return; }
      setItems(result.data.suggestions.map((s) => ({ ...s, checked: false, edited: s.allergens.join("، ") })));
      const parts: string[] = [];
      if (result.data.noEvidenceCount) parts.push(ar ? `${result.data.noEvidenceCount} صنفاً بلا دليل صريح في نصه — تُرك كما هو، وغياب الاقتراح لا يعني خلوه من مسببات الحساسية.` : `${result.data.noEvidenceCount} items had no explicit evidence in their text — left as-is; no suggestion does not mean allergen-free.`);
      if (result.data.remainingCount) parts.push(ar ? `تبقى أصناف أخرى بعد هذه الدفعة (${result.data.remainingCount}+) — شغّل الاقتراح مجدداً بعد التأكيد.` : `More items remain after this batch (${result.data.remainingCount}+) — run suggestions again after confirming.`);
      parts.push(result.data.disclaimerAr);
      setNote(parts.join(" "));
      if (!result.data.suggestions.length && !result.data.noEvidenceCount) setNote(ar ? "كل الأصناف لديها معلومات حساسية مسجلة." : "Every item already has allergen information recorded.");
    } catch {
      setError(ar ? "تعذر الاتصال بمساعد الذكاء الآن. لم يُحفظ أي شيء — حاول مجدداً بعد قليل." : "The AI assistant could not be reached. Nothing was saved — try again shortly.");
    } finally { setBusy(false); }
  }

  async function confirm() {
    if (!items || confirming || !checkedCount) return;
    setConfirming(true); setError("");
    try {
      const chosen = items.filter((item) => item.checked && item.edited.trim());
      const result = await confirmAllergens({ data: { items: chosen.map((item) => ({ productId: item.productId, allergens: item.edited.split(/[،,;]+/).map((v) => v.trim()).filter(Boolean) })) } });
      if (!result.ok) { setError(result.error); return; }
      setItems((current) => current?.filter((item) => !result.data.updated.includes(item.productId)) ?? null);
      setNote(ar
        ? `حُفظ تأكيدك لـ${result.data.updated.length} صنفاً.${result.data.skipped.length ? ` وتُرك ${result.data.skipped.length} صنفاً لأن حساسيته سُجلت في الأثناء ولم ندهسها.` : ""}`
        : `Saved your confirmation for ${result.data.updated.length} items.${result.data.skipped.length ? ` ${result.data.skipped.length} were skipped because their allergens were recorded meanwhile and we did not overwrite them.` : ""}`);
      await reload();
    } catch {
      setError(ar ? "تعذر حفظ التأكيد. لم يتغير شيء — حاول مجدداً." : "Could not save the confirmation. Nothing changed — try again.");
    } finally { setConfirming(false); }
  }

  if (missing === 0 && items === null) {
    return (
      <section aria-label={ar ? "إكمال الحساسية" : "Allergen completion"} className="flex items-center gap-3 rounded-2xl border border-line bg-paper p-4 text-sm">
        <ShieldCheck className="size-5 shrink-0 text-good" aria-hidden />
        <span>{ar ? "معلومات الحساسية مسجلة لكل الأصناف." : "Allergen information is recorded for every item."}</span>
      </section>
    );
  }

  return (
    <section aria-labelledby="allergen-bulk-title" className="grid gap-3 rounded-2xl border border-line bg-paper p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="allergen-bulk-title" className="font-semibold">{ar ? "إكمال الحساسية جماعياً" : "Complete allergens in bulk"}</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">
            {ar
              ? `${missing} صنفاً بلا معلومات حساسية. يقترح الذكاء من نص المنيو الصريح فقط، وتراجع أنت كل صنف وتؤكده بنفسك — لا حفظ تلقائي أبداً.`
              : `${missing} items have no allergen information. AI suggests only from explicit menu text; you review and confirm each item yourself — never saved automatically.`}
          </p>
        </div>
        <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => void suggest()}>
          <Sparkles className="size-4" aria-hidden />{busy ? (ar ? "جارٍ الاقتراح…" : "Suggesting…") : (ar ? "اقترح للأصناف الناقصة" : "Suggest for missing items")}
        </Button>
      </div>
      <PanelError message={error} />
      {note ? <p role="status" className="rounded-xl border border-line bg-sand/30 p-3 text-sm leading-6">{note}</p> : null}
      {items && items.length > 0 ? (
        <>
          <ul className="grid gap-2">
            {items.map((item) => (
              <li key={item.productId} className="grid gap-2 rounded-xl border border-line p-3 sm:grid-cols-[auto_1fr] sm:items-start">
                <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium">
                  <input type="checkbox" className="size-5" checked={item.checked} disabled={!canConfirm}
                    onChange={(e) => setItems((current) => current?.map((x) => x.productId === item.productId ? { ...x, checked: e.target.checked } : x) ?? null)} />
                  {item.nameAr}
                </label>
                <div className="grid gap-1">
                  <input value={item.edited} aria-label={ar ? `حساسية ${item.nameAr} المقترحة — عدّلها قبل التأكيد` : `Suggested allergens for ${item.nameAr} — edit before confirming`}
                    className="min-h-11 w-full rounded-lg border border-line bg-paper px-3 text-sm"
                    onChange={(e) => setItems((current) => current?.map((x) => x.productId === item.productId ? { ...x, edited: e.target.value } : x) ?? null)} />
                  {item.evidenceAr ? <p className="text-xs leading-5 text-muted">{ar ? "الدليل من نصك: " : "Evidence from your text: "}{item.evidenceAr}</p> : null}
                  <p className="text-xs text-warn">{ar ? "اقتراح غير مؤكد — لا يظهر للضيف حتى تؤكده أنت." : "Unconfirmed suggestion — guests do not see it until you confirm."}</p>
                </div>
              </li>
            ))}
          </ul>
          {!canConfirm ? <p className="text-sm text-muted">{ar ? "يمكنك عرض الاقتراحات، لكن التأكيد والحفظ للمالك أو المدير فقط." : "You can view suggestions, but confirming and saving is owner/admin only."}</p> : null}
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" className="min-h-11" disabled={!canConfirm || confirming || checkedCount === 0} onClick={() => void confirm()}>
              <Check className="size-4" aria-hidden />
              {confirming ? (ar ? "جارٍ الحفظ…" : "Saving…") : ar ? `أؤكد وأحفظ المحدد (${checkedCount})` : `Confirm and save selected (${checkedCount})`}
            </Button>
            <span className="text-xs text-muted">{ar ? "غير المحدد يبقى بلا حساسية كما هو." : "Unchecked items stay without allergen info, unchanged."}</span>
          </div>
        </>
      ) : null}
    </section>
  );
}

// ------------------------------------------------- upsell approval -------

export function UpsellApprovalPanel() {
  const { lang } = useLang();
  const { snapshot } = useStudio();
  const ar = lang === "ar";
  const branches = snapshot.branches.filter((b) => b.isActive);
  const [branchId, setBranchId] = useState(branches[0]?.id ?? snapshot.branches[0]?.id ?? "");
  const [candidates, setCandidates] = useState<UpsellCandidate[] | null>(null);
  const [error, setError] = useState("");
  const [busyKey, setBusyKey] = useState("");
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [approvedLocal, setApprovedLocal] = useState<Set<string>>(new Set());
  const [measurement, setMeasurement] = useState<Record<string, string>>({});
  const canManage = snapshot.role === "owner" || snapshot.role === "admin";

  const load = useCallback(async () => {
    if (!branchId || !canManage) return;
    setError("");
    try {
      const result = await getUpsellInsights({ data: { branchId } });
      if (!result.ok) { setError(result.error); setCandidates([]); return; }
      setCandidates(result.data);
    } catch {
      setError(ar ? "تعذر تحميل اقتراحات البيع الإضافي الآن." : "Upsell suggestions could not be loaded right now.");
      setCandidates([]);
    }
  }, [branchId, canManage, ar]);

  useEffect(() => { void load(); }, [load]);

  const knownPairs = useMemo(() => new Set((candidates ?? []).map((c) => c.key)), [candidates]);
  const seeds = useMemo(
    () => buildUpsellSeeds(snapshot.products, snapshot.categories).filter((seed) => !knownPairs.has([seed.sourceProductId, seed.recommendedProductId].sort().join(":"))),
    [snapshot.products, snapshot.categories, knownPairs],
  );

  async function act(key: string, sourceProductId: string, recommendedProductId: string, action: "approve" | "dismiss") {
    if (busyKey) return;
    setBusyKey(key); setError("");
    try {
      const result = action === "approve"
        ? await approveUpsell({ data: { branchId, sourceProductId, recommendedProductId } })
        : await dismissUpsell({ data: { branchId, sourceProductId, recommendedProductId } });
      if (!result.ok) { setError(result.error); return; }
      if (action === "approve") setApprovedLocal((current) => new Set(current).add(key));
      else setHidden((current) => new Set(current).add(key));
    } catch {
      setError(ar ? "تعذر تنفيذ الإجراء الآن — لم يتغير شيء." : "The action could not be completed — nothing changed.");
    } finally { setBusyKey(""); }
  }

  async function measure(key: string, sourceProductId: string, recommendedProductId: string) {
    try {
      const result = await getUpsellMeasurement({ data: { branchId, sourceProductId, recommendedProductId } });
      if (!result.ok) { setError(result.error); return; }
      const d = result.data;
      setMeasurement((current) => ({
        ...current,
        [key]: ar
          ? `آخر 30 يوماً: ${d.impressions} ظهوراً، ${d.clicks} نقرة، ${d.pairOrders} طلباً جمع الصنفين.`
          : `Last 30 days: ${d.impressions} impressions, ${d.clicks} clicks, ${d.pairOrders} orders containing both.`,
      }));
    } catch {
      setError(ar ? "تعذر قياس أداء الاقتراح الآن." : "Measurement could not be loaded right now.");
    }
  }

  if (!canManage) {
    return (
      <section aria-label={ar ? "البيع الإضافي" : "Upsell"} className="rounded-2xl border border-line bg-paper p-4 text-sm leading-6 text-muted">
        {ar ? "موافقة اقتراحات البيع الإضافي للمالك أو المدير فقط." : "Approving upsell suggestions is owner/admin only."}
      </section>
    );
  }

  const visibleCandidates = (candidates ?? []).filter((c) => !hidden.has(c.key));
  const visibleSeeds = seeds.filter((seed) => !hidden.has([seed.sourceProductId, seed.recommendedProductId].sort().join(":")));

  return (
    <section aria-labelledby="upsell-title" className="grid gap-3 rounded-2xl border border-line bg-paper p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="upsell-title" className="flex items-center gap-2 font-semibold"><TrendingUp className="size-5 text-accent" aria-hidden />{ar ? "بيع إضافي بموافقتك" : "Upsell, with your approval"}</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">
            {ar
              ? "اقتراحات «قد يناسب طلبك» لا تظهر للضيف إلا بعد موافقتك على كل زوج. المرشحات الإحصائية من مشاهدات وسلال وطلبات حقيقية، واقتراحات البداية من منطق التصنيفات وبلا دليل مبيعات بعد — مميزة بوضوح."
              : "\"Pairs well with\" suggestions reach guests only after you approve each pair. Statistical candidates come from real views, carts and orders; starter suggestions come from category logic with no sales evidence yet — clearly labelled."}
          </p>
        </div>
        {branches.length > 1 ? (
          <label className="grid gap-1 text-sm">
            <span className="text-xs text-muted">{ar ? "الفرع" : "Branch"}</span>
            <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className="min-h-11 rounded-lg border border-line bg-paper px-3">
              {branches.map((branch) => <option key={branch.id} value={branch.id}>{ar ? branch.nameAr : branch.nameEn || branch.nameAr}</option>)}
            </select>
          </label>
        ) : null}
      </div>
      <PanelError message={error} />
      {candidates === null ? <p className="text-sm text-muted">{ar ? "جارٍ تحميل الاقتراحات…" : "Loading suggestions…"}</p> : null}
      {candidates !== null && visibleCandidates.length === 0 && visibleSeeds.length === 0 ? (
        <p className="rounded-xl border border-line bg-sand/20 p-4 text-sm leading-6 text-muted">
          {ar ? "لا اقتراحات جاهزة الآن: لا أزواج إحصائية كافية بعد، ولا تصنيفات رئيسي/مشروب/حلا لبناء اقتراحات بداية. ستظهر هنا تلقائياً مع نشاط الضيوف." : "No suggestions ready yet: not enough statistical pairs, and no main/drink/dessert categories for starter suggestions. They will appear here as guest activity grows."}
        </p>
      ) : null}
      <ul className="grid gap-2">
        {visibleCandidates.map((candidate) => {
          const approved = candidate.approved || approvedLocal.has(candidate.key);
          return (
            <li key={candidate.key} className="grid gap-2 rounded-xl border border-line p-3">
              <p className="text-sm font-medium">{ar ? `${candidate.sourceNameAr} + ${candidate.recommendedNameAr}` : `${candidate.sourceNameEn} + ${candidate.recommendedNameEn}`}</p>
              <p className="text-xs leading-5 text-muted">
                {ar
                  ? `دليل إحصائي (${candidate.evidenceLevel === "strong" ? "قوي" : "نامٍ"}): ${candidate.coViewSessions} جلسة مشاهدة مشتركة، ${candidate.coCartOrders} سلة، ${candidate.coOrderOrders} طلباً مكتملاً جمعهما (30 يوماً).`
                  : `Statistical evidence (${candidate.evidenceLevel}): ${candidate.coViewSessions} co-view sessions, ${candidate.coCartOrders} carts, ${candidate.coOrderOrders} completed orders with both (30 days).`}
              </p>
              {measurement[candidate.key] ? <p role="status" className="text-xs font-medium">{measurement[candidate.key]}</p> : null}
              <div className="flex flex-wrap gap-2">
                {approved ? (
                  <>
                    <span className="inline-flex min-h-11 items-center gap-1 rounded-md bg-good/10 px-3 text-sm font-medium text-good"><Check className="size-4" aria-hidden />{ar ? "معتمد ويظهر للضيف" : "Approved, shown to guests"}</span>
                    <Button type="button" variant="outline" className="min-h-11" onClick={() => void measure(candidate.key, candidate.sourceProductId, candidate.recommendedProductId)}>{ar ? "قياس الأداء" : "Measure"}</Button>
                    <Button type="button" variant="ghost" className="min-h-11" disabled={busyKey === candidate.key} onClick={() => void act(candidate.key, candidate.sourceProductId, candidate.recommendedProductId, "dismiss")}>{ar ? "إيقاف" : "Turn off"}</Button>
                  </>
                ) : (
                  <>
                    <Button type="button" className="min-h-11" disabled={busyKey === candidate.key} onClick={() => void act(candidate.key, candidate.sourceProductId, candidate.recommendedProductId, "approve")}>{ar ? "اعتماد للضيف" : "Approve for guests"}</Button>
                    <Button type="button" variant="ghost" className="min-h-11" disabled={busyKey === candidate.key} onClick={() => void act(candidate.key, candidate.sourceProductId, candidate.recommendedProductId, "dismiss")}>{ar ? "تجاهل" : "Dismiss"}</Button>
                  </>
                )}
              </div>
            </li>
          );
        })}
        {visibleSeeds.map((seed) => {
          const key = [seed.sourceProductId, seed.recommendedProductId].sort().join(":");
          const approved = approvedLocal.has(key);
          return (
            <li key={key} className="grid gap-2 rounded-xl border border-dashed border-line p-3">
              <p className="text-sm font-medium">{seed.sourceNameAr} + {seed.recommendedNameAr}</p>
              <p className="text-xs leading-5 text-muted">{ar ? seed.reasonAr : seed.reasonEn}</p>
              {measurement[key] ? <p role="status" className="text-xs font-medium">{measurement[key]}</p> : null}
              <div className="flex flex-wrap gap-2">
                {approved ? (
                  <>
                    <span className="inline-flex min-h-11 items-center gap-1 rounded-md bg-good/10 px-3 text-sm font-medium text-good"><Check className="size-4" aria-hidden />{ar ? "معتمد ويظهر للضيف" : "Approved, shown to guests"}</span>
                    <Button type="button" variant="outline" className="min-h-11" onClick={() => void measure(key, seed.sourceProductId, seed.recommendedProductId)}>{ar ? "قياس الأداء" : "Measure"}</Button>
                    <Button type="button" variant="ghost" className="min-h-11" disabled={busyKey === key} onClick={() => void act(key, seed.sourceProductId, seed.recommendedProductId, "dismiss")}>{ar ? "إيقاف" : "Turn off"}</Button>
                  </>
                ) : (
                  <>
                    <Button type="button" variant="outline" className="min-h-11" disabled={busyKey === key} onClick={() => void act(key, seed.sourceProductId, seed.recommendedProductId, "approve")}>{ar ? "اعتماد كبداية" : "Approve as starter"}</Button>
                    <Button type="button" variant="ghost" className="min-h-11" onClick={() => setHidden((current) => new Set(current).add(key))}>{ar ? "إخفاء" : "Hide"}</Button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ------------------------------------------------- messy order -----------

export function MessyOrderPanel() {
  const { lang } = useLang();
  const { snapshot } = useStudio();
  const ar = lang === "ar";
  const [text, setText] = useState("");
  const [lines, setLines] = useState<MessyOrderLine[] | null>(null);
  const [copied, setCopied] = useState(false);

  const total = useMemo(() => Math.round((lines ?? []).reduce((sum, line) => sum + (line.unitPrice != null ? line.unitPrice * line.quantity : 0), 0) * 100) / 100, [lines]);
  const unmatched = lines?.filter((line) => !line.matched).length ?? 0;

  function parse() {
    const draft = parseMessyOrder(text, snapshot.products);
    setLines(draft.lines);
    setCopied(false);
  }

  async function copyDraft() {
    if (!lines) return;
    const body = lines.map((line) => line.matched
      ? `${line.quantity} × ${line.productNameAr} — ${formatSar((line.unitPrice ?? 0) * line.quantity, lang)}`
      : `${ar ? "غير مؤكد" : "Unconfirmed"}: ${line.raw}`).join("\n")
      + `\n${ar ? "الإجمالي (المؤكد فقط)" : "Total (confirmed only)"}: ${formatSar(total, lang)}`;
    try { await navigator.clipboard.writeText(body); setCopied(true); } catch { setCopied(false); }
  }

  return (
    <section aria-labelledby="messy-order-title" className="grid gap-3 rounded-2xl border border-line bg-paper p-4 sm:p-5">
      <div>
        <h2 id="messy-order-title" className="flex items-center gap-2 font-semibold"><MessageSquareText className="size-5 text-accent" aria-hidden />{ar ? "طلب واتساب فوضوي → مسودة طلب" : "Messy WhatsApp order → order draft"}</h2>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">
          {ar
            ? "الصق نص طلب العميل كما وصلك، وسنطابقه مع أصناف منيوك الحالية. ما لا يتطابق يبقى حرفياً وموسوماً «غير مؤكد» — لا نخمّن. المسودة للمراجعة والتأكيد مع العميل، ولا يُنشأ طلب تلقائياً. حالياً نص فقط؛ الرسائل الصوتية غير مفعّلة بعد."
            : "Paste the customer's order text as received and we match it against your current menu. Anything unmatched stays verbatim, flagged unconfirmed — never guessed. The draft is for review and confirmation with the customer; no order is created automatically. Text only for now; voice notes are not enabled yet."}
        </p>
      </div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4}
        aria-label={ar ? "نص طلب العميل" : "Customer order text"}
        placeholder={ar ? "مثال: ابغى 2 فلات وايت وواحد كرواسون، وكنافة بدون سكر زيادة" : "e.g. 2 flat white and one croissant please"}
        className="w-full rounded-xl border border-line bg-paper p-3 text-sm leading-6" />
      <div className="flex flex-wrap gap-2">
        <Button type="button" className="min-h-11" disabled={!text.trim()} onClick={parse}>{ar ? "حوّله إلى مسودة" : "Turn into a draft"}</Button>
        {lines ? <Button type="button" variant="outline" className="min-h-11" onClick={() => void copyDraft()}><ClipboardCopy className="size-4" aria-hidden />{copied ? (ar ? "نُسخت المسودة" : "Draft copied") : (ar ? "نسخ المسودة" : "Copy draft")}</Button> : null}
      </div>
      {lines ? (
        lines.length === 0 ? <p className="text-sm text-muted">{ar ? "لا أسطر في النص." : "No lines in the text."}</p> : (
          <div className="grid gap-2">
            <ul className="grid gap-2">
              {lines.map((line, index) => (
                <li key={`${line.raw}-${index}`} className={`flex flex-wrap items-center gap-3 rounded-xl border p-3 text-sm ${line.matched ? "border-line" : "border-warn/50 bg-warn/5"}`}>
                  <span className="min-w-0 flex-1">
                    {line.matched ? (
                      <><span className="font-medium">{line.productNameAr}</span>
                        <span className="block text-xs text-muted">{ar ? "من النص: " : "From text: "}«{line.raw}»{line.unavailable ? (ar ? " · الصنف غير متاح حالياً" : " · currently unavailable") : ""}</span></>
                    ) : (
                      <><span className="font-medium">{ar ? "غير مؤكد — راجعه مع العميل" : "Unconfirmed — check with the customer"}</span>
                        <span className="block text-xs text-muted" dir="auto">«{line.raw}»</span></>
                    )}
                  </span>
                  {line.matched ? (
                    <>
                      <label className="flex items-center gap-1 text-xs text-muted">
                        {ar ? "الكمية" : "Qty"}
                        <input type="number" min={1} max={99} value={line.quantity} aria-label={ar ? `كمية ${line.productNameAr}` : `Quantity of ${line.productNameAr}`}
                          className="min-h-11 w-16 rounded-lg border border-line bg-paper px-2 text-center text-sm" dir="ltr"
                          onChange={(e) => {
                            const quantity = Math.min(99, Math.max(1, Number(e.target.value) || 1));
                            setLines((current) => current?.map((x, i) => i === index ? { ...x, quantity } : x) ?? null);
                          }} />
                      </label>
                      <span className="tabular font-medium">{formatSar((line.unitPrice ?? 0) * line.quantity, lang)}</span>
                    </>
                  ) : null}
                  <button type="button" aria-label={ar ? "حذف السطر" : "Remove line"} className="grid size-11 place-items-center rounded-lg text-muted hover:bg-sand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => setLines((current) => current?.filter((_, i) => i !== index) ?? null)}>
                    <X className="size-4" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
            <p role="status" className="text-sm leading-6">
              {ar ? `الإجمالي المؤكد: ${formatSar(total, lang)}` : `Confirmed total: ${formatSar(total, lang)}`}
              {unmatched ? (ar ? ` · ${unmatched} سطراً غير مؤكد لم يدخل في الإجمالي — أكّده مع العميل قبل التنفيذ.` : ` · ${unmatched} unconfirmed line(s) excluded from the total — confirm with the customer before preparing.`) : ""}
            </p>
          </div>
        )
      ) : null}
    </section>
  );
}

// ------------------------------------------------- rating reply draft ----

export function RatingReplyDraft({ rating, comment }: { rating: number | null; comment: string | null }) {
  const { lang } = useLang();
  const { snapshot } = useStudio();
  const ar = lang === "ar";
  const [draft, setDraft] = useState("");
  const [source, setSource] = useState<"ai" | "template" | "">("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  async function generate() {
    if (busy) return;
    setBusy(true); setCopied(false);
    try {
      const result = await draftRatingReply({ data: { rating, comment: comment ?? undefined, lang } });
      if (result.ok) { setDraft(result.data.reply); setSource("ai"); return; }
      throw new Error(result.error);
    } catch {
      // Honest fallback: a ready template, labelled as such.
      setDraft(ratingReplyDraft({ rating, tenantNameAr: snapshot.tenant.nameAr, lang }));
      setSource("template");
    } finally { setBusy(false); }
  }

  return (
    <div className="grid gap-2">
      <div>
        <Button type="button" variant="outline" className="min-h-11" disabled={busy} onClick={() => void generate()}>
          <Sparkles className="size-4" aria-hidden />{busy ? (ar ? "جارٍ إعداد المسودة…" : "Drafting…") : (ar ? "مسودة رد" : "Draft a reply")}
        </Button>
      </div>
      {draft ? (
        <div className="grid gap-2 rounded-xl border border-line bg-sand/20 p-3">
          <p className="text-xs font-medium text-muted">
            {source === "ai"
              ? (ar ? "مسودة بالذكاء — عدّلها وأرسلها بنفسك؛ لا تُرسل تلقائياً." : "AI draft — edit and send it yourself; nothing is sent automatically.")
              : (ar ? "تعذر الذكاء الآن، فهذه مسودة جاهزة — عدّلها وأرسلها بنفسك؛ لا تُرسل تلقائياً." : "AI is unavailable right now, so this is a ready template — edit and send it yourself; nothing is sent automatically.")}
          </p>
          <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={3} aria-label={ar ? "مسودة الرد القابلة للتعديل" : "Editable reply draft"}
            className="w-full rounded-lg border border-line bg-paper p-3 text-sm leading-6" />
          <div>
            <Button type="button" variant="outline" className="min-h-11" onClick={() => { void navigator.clipboard.writeText(draft).then(() => setCopied(true)).catch(() => setCopied(false)); }}>
              <ClipboardCopy className="size-4" aria-hidden />{copied ? (ar ? "نُسخت" : "Copied") : (ar ? "نسخ الرد" : "Copy reply")}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
