import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowUpLeft, CheckCircle2, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StudioPerformanceTabs } from "@/components/studio-performance-tabs";
import { ErrorState, LoadingState } from "@/components/state-panel";
import { useLang } from "@/lib/lang";
import { getOwnerAnalytics } from "@/lib/menu/owner";
import { buildIntelligenceDataQuality, type IntelligenceDataQuality } from "@/lib/menu/intelligence-data-quality";
import { useStudio } from "@/lib/menu/studio";
import { buildMenuGrowthAdvisor, type MenuGrowthAdvisor } from "@/lib/menu/growth-advisor";
import type { OwnerAnalytics } from "@/lib/menu/types";

export const Route = createFileRoute("/studio/intelligence-actions")({ component: IntelligenceActionsPage });

type LoadState = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; data: OwnerAnalytics };

function IntelligenceActionsPage() {
  const { lang } = useLang();
  const { snapshot } = useStudio();
  const [state, setState] = useState<LoadState>({ status: "loading" });
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback((refresh = false) => {
    if (refresh) setRefreshing(true);
    else setState({ status: "loading" });

    getOwnerAnalytics({ data: { days: 7 } })
      .then((result) => setState(result.ok ? { status: "ready", data: result.data } : { status: "error", message: result.error }))
      .catch((error: unknown) => setState({ status: "error", message: error instanceof Error ? error.message : "تعذر تحميل الإجراءات" }))
      .finally(() => setRefreshing(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const advisor = useMemo<MenuGrowthAdvisor | null>(() => {
    if (state.status !== "ready") return null;
    return buildMenuGrowthAdvisor(snapshot, state.data);
  }, [snapshot, state]);

  const evidenceQuality = useMemo<IntelligenceDataQuality | null>(() => {
    if (state.status !== "ready") return null;
    return buildIntelligenceDataQuality(state.data, new Date());
  }, [state]);

  if (state.status === "error") return <div className="mx-auto grid max-w-5xl gap-4"><ErrorState message={state.message} /><div><Button type="button" variant="outline" className="min-h-11" onClick={() => load()}>{lang === "ar" ? "إعادة المحاولة" : "Retry"}</Button></div></div>;
  if (state.status === "loading" || !advisor || !evidenceQuality) return <div className="mx-auto max-w-5xl"><LoadingState /></div>;

  const isAr = lang === "ar";
  const actions = advisor.actions;
  const highCount = actions.filter((action) => action.priority === "high").length;
  const mediumCount = actions.filter((action) => action.priority === "medium").length;
  const qualityLabel = evidenceQuality.status === "fresh" ? (isAr ? "البيانات حديثة" : "Evidence is fresh") : evidenceQuality.status === "stale" ? (isAr ? "البيانات قديمة" : "Evidence is stale") : (isAr ? "بيانات غير كافية" : "Insufficient evidence");
  const qualityClass = evidenceQuality.status === "fresh" ? "bg-good/10 text-good" : evidenceQuality.status === "stale" ? "bg-warning/10 text-warning" : "bg-sand text-muted";

  return (
    <div className="mx-auto grid max-w-5xl gap-6">
      <StudioPerformanceTabs active="actions" />
      {/* section, not header: a global internal rule forces light surfaces on <header>, which blanked this dark card */}
      <section className="rounded-3xl border border-line bg-ink p-6 text-paper md:p-8">
        <div className="flex items-center gap-2 text-paper/70"><Sparkles className="size-4" aria-hidden="true" /><span className="text-xs font-semibold uppercase tracking-[.18em]">{isAr ? "الأداء والنصائح" : "Performance & tips"}</span></div>
        <div className="mt-3 flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="font-display text-3xl font-semibold md:text-4xl">{isAr ? "وش أسوي؟ خطوات واضحة من بياناتك" : "What should I do? Clear steps from your data"}</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-paper/70">{isAr ? "الإجراءات أدناه مشتقة من بيانات القائمة والتحليلات الموثقة. لا يتم تنفيذ أي تغيير تلقائيًا." : "These actions are derived from verified menu and analytics data. Nothing is changed automatically."}</p>
          </div>
          <Button type="button" variant="outline" onClick={() => load(true)} disabled={refreshing} className="min-h-11 border-paper/20 bg-paper/10 text-paper hover:bg-paper/15 hover:text-paper" aria-label={isAr ? "تحديث الإجراءات" : "Refresh actions"}>
            <RefreshCw className={`size-4 ${refreshing ? "animate-spin" : ""}`} aria-hidden="true" />
            {isAr ? "تحديث" : "Refresh"}
          </Button>
        </div>
      </section>

      <section className="rounded-3xl border border-line bg-paper p-5" aria-label={isAr ? "جودة الأدلة" : "Evidence quality"}>
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[.16em] text-accent">{isAr ? "جودة الدليل" : "Evidence quality"}</p>
            <p className="mt-1 text-sm text-muted">{isAr ? evidenceQuality.messageAr : evidenceQuality.messageEn}</p>
          </div>
          <span className={`inline-flex w-fit rounded-full px-3 py-1 text-xs font-semibold ${qualityClass}`}>{qualityLabel}</span>
        </div>
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted">
          <span>{isAr ? "نافذة التحليل" : "Analysis window"}: {evidenceQuality.rangeDays} {isAr ? "أيام" : "days"}</span>
          <span>{isAr ? "الأيام المرصودة" : "Observed days"}: {evidenceQuality.observedDays}</span>
          {evidenceQuality.latestObservedDay ? <span>{isAr ? "آخر يوم" : "Latest day"}: {evidenceQuality.latestObservedDay}</span> : null}
        </div>
        {evidenceQuality.status !== "fresh" ? <p className="mt-3 text-xs leading-5 text-muted">{isAr ? "راجع حداثة البيانات قبل اتخاذ قرار جديد. التحديث يعيد تحميل الدليل من المصدر الحالي." : "Review evidence freshness before taking a new decision. Refresh reloads evidence from the current source."}</p> : null}
      </section>

      <section className="grid grid-cols-3 gap-3" aria-label={isAr ? "ملخص الأولويات" : "Priority summary"}>
        <SummaryCard label={isAr ? "كل الإجراءات" : "All actions"} value={actions.length} />
        <SummaryCard label={isAr ? "أولوية عالية" : "High priority"} value={highCount} />
        <SummaryCard label={isAr ? "أولوية متوسطة" : "Medium priority"} value={mediumCount} />
      </section>

      <section className="grid gap-4 rounded-3xl border border-line bg-paper p-6">
        <div className="flex items-end justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[.16em] text-accent">{isAr ? "الأولوية الآن" : "Current priorities"}</p><h2 className="mt-1 font-display text-2xl font-semibold">{isAr ? "ما الذي يمكنك تنفيذه؟" : "What can you act on?"}</h2><p className="mt-1 text-sm text-muted">{advisor.summaryAr && isAr ? advisor.summaryAr : advisor.summaryEn}</p></div><span className="rounded-full bg-sand px-3 py-1 text-xs font-medium">{actions.length} {isAr ? "إجراءات" : "actions"}</span></div>
        {actions.length === 0 ? (
          <div className="flex items-center gap-3 rounded-2xl border border-line bg-sand/20 p-5 text-sm"><CheckCircle2 className="size-5 shrink-0 text-good" /><span>{isAr ? "لا توجد إجراءات موثقة أعلى أولوية الآن." : "There are no higher-priority verified actions right now."}</span></div>
        ) : (
          <div className="grid gap-3">
            {actions.map((action, index) => (
              <article key={action.key} className="grid gap-4 rounded-2xl border border-line bg-sand/20 p-5 md:grid-cols-[auto_1fr_auto] md:items-center">
                <span className="grid size-9 place-items-center rounded-full bg-ink text-sm font-semibold text-paper" aria-hidden="true">{index + 1}</span>
                <div>
                  <div className="flex flex-wrap items-center gap-2"><h3 className="font-medium">{isAr ? action.titleAr : action.titleEn}</h3><span className="rounded-full bg-paper px-2.5 py-1 text-xs text-muted">{action.priority === "high" ? (isAr ? "عالية" : "High") : action.priority === "medium" ? (isAr ? "متوسطة" : "Medium") : (isAr ? "متابعة" : "Monitor")}</span></div>
                  <p className="mt-1 text-sm leading-6 text-muted">{isAr ? action.reasonAr : action.reasonEn}</p>
                  <p className="mt-2 text-xs font-medium text-muted">{isAr ? action.metricAr : action.metricEn}</p>
                </div>
                <Button asChild size="sm" className="min-h-11"><Link to={action.href}>{isAr ? "فتح الإجراء" : "Open action"}<ArrowUpLeft className="size-4" aria-hidden="true" /></Link></Button>
              </article>
            ))}
          </div>
        )}
      </section>

      <div><Button asChild variant="outline" className="min-h-11"><Link to="/studio/intelligence">{isAr ? "صحة القائمة والإشارات" : "Menu health & signals"}</Link></Button></div>

      <section className="rounded-3xl border border-line bg-sand/10 p-6 text-sm leading-6 text-muted">
        {isAr ? "هذه الصفحة تنظم الإجراءات المقترحة فقط. مصدر الحقيقة هو بيانات Menu V3 الحالية، وصاحب المطعم هو من يراجع ويقرر التنفيذ." : "This page only organizes recommended actions. Menu V3's current data remains the source of truth, and the owner reviews and decides what to execute."}
      </section>
    </div>
  );
}

function SummaryCard({ label, value }: { label: string; value: number }) {
  return <article className="rounded-2xl border border-line bg-paper p-4"><p className="text-xs font-medium text-muted">{label}</p><p className="mt-2 font-display text-3xl font-semibold tabular">{value}</p></article>;
}
