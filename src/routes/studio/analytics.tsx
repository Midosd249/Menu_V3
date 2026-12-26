import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ErrorState, LoadingState } from "@/components/state-panel";
import { Button } from "@/components/ui/button";
import { StudioPerformanceTabs } from "@/components/studio-performance-tabs";
import { useLang } from "@/lib/lang";
import { copy, t } from "@/lib/menu/i18n";
import { buildGrowthMetrics } from "@/lib/menu/growth";
import { getOwnerAnalytics } from "@/lib/menu/owner";
import { useStudio } from "@/lib/menu/studio";
import { getOwnerOrderValueAnalytics, getOwnerOrderValueAnalyticsTenants, type OrderValueAnalytics, type OrderValueAnalyticsPeriod, type OrderValueAnalyticsTenant } from "@/lib/menu/order-value-analytics";
import type { OwnerAnalytics, StudioSnapshot } from "@/lib/menu/types";

export const Route = createFileRoute("/studio/analytics")({ component: AnalyticsPage });

function AnalyticsPage() {
  const { lang } = useLang();
  const { snapshot } = useStudio();
  const [days, setDays] = useState<7 | 30>(7);
  const [orderValuePeriod, setOrderValuePeriod] = useState<OrderValueAnalyticsPeriod>({ type: "today" });
  const [orderValueTenants, setOrderValueTenants] = useState<OrderValueAnalyticsTenant[]>([]);
  const [orderValueTenantId, setOrderValueTenantId] = useState("");
  const [orderValueBranchId, setOrderValueBranchId] = useState("all");
  const [orderValueState, setOrderValueState] = useState<
    | { status: "loading" }
    | { status: "error"; message: string }
    | { status: "ok"; data: OrderValueAnalytics }
  >({ status: "loading" });
  const [state, setState] = useState<
    | { status: "loading" }
    | { status: "error"; message: string }
    | { status: "ok"; data: OwnerAnalytics }
  >({ status: "loading" });

  useEffect(() => {
    setState({ status: "loading" });
    getOwnerAnalytics({ data: { days } })
      .then((analyticsResult) => {
        if (!analyticsResult.ok) {
          setState({ status: "error", message: analyticsResult.error });
          return;
        }
        setState({ status: "ok", data: analyticsResult.data });
      })
      .catch((err: unknown) => setState({ status: "error", message: err instanceof Error ? err.message : t(copy.state.error, lang) }));
  }, [days, lang]);

  useEffect(() => {
    let active = true;
    void getOwnerOrderValueAnalyticsTenants()
      .then((result) => {
        if (!active) return;
        if (!result.ok) {
          setOrderValueState({ status: "error", message: result.error });
          return;
        }
        setOrderValueTenants(result.data);
        if (result.data.length === 0) {
          setOrderValueState({ status: "error", message: lang === "ar" ? "لا توجد بيانات قيمة طلبات متاحة لهذا الحساب حالياً." : "No order-value data is available for this account right now." });
          return;
        }
        setOrderValueTenantId((current) => current && result.data.some((tenant) => tenant.id === current)
          ? current
          : result.data[0]?.id ?? "");
      })
      .catch((error: unknown) => {
        if (!active) return;
        setOrderValueState({ status: "error", message: error instanceof Error ? error.message : t(copy.state.error, lang) });
      });
    return () => {
      active = false;
    };
  }, [lang]);

  useEffect(() => {
    let active = true;
    if (!orderValueTenantId) return () => { active = false; };
    if (orderValuePeriod.type === "custom" && (!orderValuePeriod.startLocal || !orderValuePeriod.endLocal)) {
      setOrderValueState({ status: "error", message: t(copy.analytics.orderValueCustomRequired, lang) });
      return () => {
        active = false;
      };
    }
    setOrderValueState({ status: "loading" });
    let settled = false;
    const timeout = window.setTimeout(() => {
      if (!active || settled) return;
      setOrderValueState({ status: "error", message: lang === "ar" ? "استغرق تحميل قيمة الطلبات وقتاً أطول من المعتاد. أعد المحاولة بعد قليل." : "Order-value analytics took longer than usual. Please retry shortly." });
    }, 15_000);
    void getOwnerOrderValueAnalytics({
      data: {
        period: orderValuePeriod,
        tenantId: orderValueTenantId,
        branchId: orderValueBranchId === "all" ? undefined : orderValueBranchId,
      },
    })
      .then((result) => {
        settled = true;
        window.clearTimeout(timeout);
        if (!active) return;
        if (!result.ok) {
          setOrderValueState({
            status: "error",
            message: result.code === "data_quality" ? t(copy.analytics.orderValueDataQuality, lang) : result.error,
          });
          return;
        }
        setOrderValueState({ status: "ok", data: result.data });
      })
      .catch((error: unknown) => {
        settled = true;
        window.clearTimeout(timeout);
        if (!active) return;
        setOrderValueState({ status: "error", message: error instanceof Error ? error.message : t(copy.state.error, lang) });
      });
    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [orderValuePeriod, orderValueTenantId, orderValueBranchId, lang]);

  return (
    <div className="mx-auto grid max-w-5xl gap-6">
      <StudioPerformanceTabs active="numbers" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold">{t(copy.analytics.title, lang)}</h1>
          <p className="mt-1 text-sm text-muted">{lang === "ar" ? "من أرقام المنيو إلى قرارات نمو قابلة للتنفيذ." : "Turn menu signals into actionable growth decisions."}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" className="min-h-11" variant={days === 7 ? "solid" : "outline"} onClick={() => setDays(7)}>{t(copy.analytics.days7, lang)}</Button>
          <Button type="button" size="sm" className="min-h-11" variant={days === 30 ? "solid" : "outline"} onClick={() => setDays(30)}>{t(copy.analytics.days30, lang)}</Button>
        </div>
      </div>
      {state.status === "loading" ? <LoadingState /> : null}
      {state.status === "error" ? <ErrorState message={state.message} /> : null}
      {state.status === "ok" ? <AnalyticsContent analytics={state.data} studio={snapshot} lang={lang} /> : null}
      <OrderValueAnalyticsPanel
        state={orderValueState}
        period={orderValuePeriod}
        tenantId={orderValueTenantId}
        tenants={orderValueTenants}
        branchId={orderValueBranchId}
        branches={orderValueTenants.find((tenant) => tenant.id === orderValueTenantId)?.branches ?? []}
        onPeriodChange={setOrderValuePeriod}
        onTenantChange={(tenantId) => {
          setOrderValueTenantId(tenantId);
          setOrderValueBranchId("all");
        }}
        onBranchChange={setOrderValueBranchId}
        lang={lang}
      />
    </div>
  );
}

function formatSar(value: number, lang: "ar" | "en") {
  return new Intl.NumberFormat(lang === "ar" ? "ar-SA-u-nu-latn" : "en-SA", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

function OrderValueAnalyticsPanel({
  state,
  period,
  tenantId,
  tenants,
  branchId,
  branches,
  onPeriodChange,
  onTenantChange,
  onBranchChange,
  lang,
}: {
  state:
    | { status: "loading" }
    | { status: "error"; message: string }
    | { status: "ok"; data: OrderValueAnalytics };
  period: OrderValueAnalyticsPeriod;
  tenantId: string;
  tenants: OrderValueAnalyticsTenant[];
  branchId: string;
  branches: OrderValueAnalyticsTenant["branches"];
  onPeriodChange: (period: OrderValueAnalyticsPeriod) => void;
  onTenantChange: (tenantId: string) => void;
  onBranchChange: (branchId: string) => void;
  lang: "ar" | "en";
}) {
  const customStart = period.type === "custom" ? period.startLocal : "";
  const customEnd = period.type === "custom" ? period.endLocal : "";
  const updateCustom = (key: "startLocal" | "endLocal", value: string) => {
    const next = { type: "custom", startLocal: customStart, endLocal: customEnd, [key]: value } as OrderValueAnalyticsPeriod;
    onPeriodChange(next);
  };
  const periodButtons: Array<{ type: "today" | "week" | "month"; label: string }> = [
    { type: "today", label: t(copy.analytics.orderValueToday, lang) },
    { type: "week", label: t(copy.analytics.orderValueWeek, lang) },
    { type: "month", label: t(copy.analytics.orderValueMonth, lang) },
  ];
  return (
    <section className="grid gap-5 rounded-2xl border border-line bg-paper p-5" aria-labelledby="order-value-title">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.16em] text-accent">{t(copy.analytics.orderValueEyebrow, lang)}</p>
          <h2 id="order-value-title" className="mt-1 font-display text-xl font-semibold">{t(copy.analytics.orderValueTitle, lang)}</h2>
          <p className="mt-1 max-w-2xl text-sm text-muted">{t(copy.analytics.orderValueDescription, lang)}</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">
            <span>{t(copy.analytics.orderValueTenant, lang)}</span>
            <select
              aria-label={t(copy.analytics.orderValueTenant, lang)}
              value={tenantId}
              onChange={(event) => onTenantChange(event.target.value)}
              className="min-h-11 rounded-lg border border-line bg-paper px-3 text-sm"
            >
              {tenants.map((tenant) => (
                <option key={tenant.id} value={tenant.id}>{lang === "ar" ? tenant.nameAr || tenant.nameEn : tenant.nameEn || tenant.nameAr}</option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            <span>{t(copy.analytics.orderValueBranch, lang)}</span>
            <select
              aria-label={t(copy.analytics.orderValueBranch, lang)}
              value={branchId}
              onChange={(event) => onBranchChange(event.target.value)}
              className="min-h-11 rounded-lg border border-line bg-paper px-3 text-sm"
            >
              <option value="all">{t(copy.analytics.orderValueAllBranches, lang)}</option>
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>{lang === "ar" ? branch.nameAr || branch.nameEn : branch.nameEn || branch.nameAr}</option>
              ))}
            </select>
          </label>
        </div>
      </div>
      <div className="grid gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label={t(copy.analytics.orderValuePeriod, lang)}>
          {periodButtons.map((item) => (
            <Button
              key={item.type}
              type="button"
              size="sm"
              variant={period.type === item.type ? "solid" : "outline"}
              onClick={() => onPeriodChange({ type: item.type })}
            >
              {item.label}
            </Button>
          ))}
          <Button type="button" size="sm" variant={period.type === "custom" ? "solid" : "outline"} onClick={() => onPeriodChange({ type: "custom", startLocal: customStart, endLocal: customEnd })}>
            {t(copy.analytics.orderValueCustom, lang)}
          </Button>
        </div>
        {period.type === "custom" ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm">
              <span>{t(copy.analytics.orderValueStart, lang)}</span>
              <input type="datetime-local" value={customStart} onChange={(event) => updateCustom("startLocal", event.target.value)} className="min-h-11 rounded-lg border border-line bg-paper px-3" dir="ltr" />
            </label>
            <label className="grid gap-1 text-sm">
              <span>{t(copy.analytics.orderValueEnd, lang)}</span>
              <input type="datetime-local" value={customEnd} onChange={(event) => updateCustom("endLocal", event.target.value)} className="min-h-11 rounded-lg border border-line bg-paper px-3" dir="ltr" />
            </label>
          </div>
        ) : null}
      </div>
      {state.status === "loading" ? <LoadingState label={t(copy.analytics.orderValueLoading, lang)} /> : null}
      {state.status === "error" ? <ErrorState message={state.message} /> : null}
      {state.status === "ok" ? <OrderValueContent data={state.data} lang={lang} /> : null}
    </section>
  );
}

function OrderValueContent({ data, lang }: { data: OrderValueAnalytics; lang: "ar" | "en" }) {
  const max = Math.max(...data.dailyTrend.map((point) => point.orderValue), 1);
  return (
    <>
      {!data.dataQuality.currencyConsistent ? <p className="rounded-lg border border-warn px-3 py-2 text-sm">{t(copy.analytics.orderValueDataQuality, lang)}</p> : null}
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label={t(copy.analytics.orderValueMetric, lang)} value={formatSar(data.orderValue, lang)} />
        <Stat label={t(copy.analytics.orderCountMetric, lang)} value={new Intl.NumberFormat(lang === "ar" ? "ar-SA-u-nu-latn" : "en-SA").format(data.orderCount)} />
        <Stat label={t(copy.analytics.averageOrderValueMetric, lang)} value={data.averageOrderValue == null ? "—" : formatSar(data.averageOrderValue, lang)} />
      </div>
      <div className="grid gap-3 rounded-xl border border-line p-4">
        <div>
          <h3 className="font-medium">{t(copy.analytics.dailyOrderValue, lang)}</h3>
          <p className="mt-1 text-xs text-muted">{data.period.start.slice(0, 10)} → {data.period.end.slice(0, 10)}</p>
        </div>
        {data.dailyTrend.length ? (
          <div className="grid gap-2">
            {data.dailyTrend.map((point) => (
              <div key={point.day} className="grid gap-1">
                <div className="flex justify-between text-xs"><span>{point.day}</span><span className="tabular">{formatSar(point.orderValue, lang)}</span></div>
                <div className="h-2 overflow-hidden rounded-full bg-sand"><div className="h-full rounded-full bg-accent" style={{ width: `${(point.orderValue / max) * 100}%` }} /></div>
              </div>
            ))}
          </div>
        ) : <p className="text-sm text-muted">{t(copy.analytics.orderValueNoTrend, lang)}</p>}
      </div>
      <p className="text-xs leading-5 text-muted">{t(copy.analytics.orderValueTransparency, lang)}</p>
    </>
  );
}

function AnalyticsContent({ analytics, studio, lang }: { analytics: OwnerAnalytics; studio: StudioSnapshot; lang: "ar" | "en" }) {
  const hasData = analytics.visits > 0 || analytics.productViews > 0 || analytics.qrScans > 0;
  return (
    <>
      {!hasData ? (
        <>
          <p className="rounded-xl border border-line px-4 py-10 text-center text-sm text-muted">{t(copy.state.noDataYet, lang)}</p>
          <VisibilityReadiness studio={studio} analytics={analytics} lang={lang} />
        </>
      ) : null}
      {hasData ? (
        <>
          <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label={t(copy.analytics.visits, lang)} value={analytics.visits} />
            <Stat label={t(copy.analytics.sessions, lang)} value={analytics.uniqueSessions} />
            <Stat label={t(copy.analytics.views, lang)} value={analytics.productViews} />
            <Stat label={t(copy.analytics.qr, lang)} value={analytics.qrScans} />
          </section>
          <GrowthFunnel analytics={analytics} lang={lang} />
          <GrowthStory analytics={analytics} lang={lang} />
          <VisibilityReadiness studio={studio} analytics={analytics} lang={lang} />
          <ExperimentationBoard analytics={analytics} lang={lang} />
          <section className="grid gap-3 rounded-xl border border-line p-5 sm:grid-cols-2">
            <Stat label={t(copy.analytics.wa, lang)} value={analytics.whatsappClicks} />
            <div><p className="text-xs text-muted">{t(copy.analytics.language, lang)}</p><p className="mt-1 text-sm">عربي {analytics.langAr} · EN {analytics.langEn}</p></div>
          </section>
          {analytics.series.length ? <section className="rounded-xl border border-line p-5"><h2 className="mb-3 font-medium">{t(copy.analytics.visits, lang)}</h2><SimpleBars points={analytics.series.map((p) => ({ label: p.day.slice(5), value: p.visits + p.views }))} /></section> : null}
          <Rank title={t(copy.analytics.topItems, lang)} rows={analytics.topProducts} lang={lang} />
          <Rank title={t(copy.analytics.byCategory, lang)} rows={analytics.byCategory} lang={lang} />
        </>
      ) : null}
    </>
  );
}

function GrowthFunnel({ analytics, lang }: { analytics: OwnerAnalytics; lang: "ar" | "en" }) {
  const metrics = buildGrowthMetrics(analytics);
  const opportunity = {
    ar: {
      baseline: "اجمع أولاً عينة كافية قبل الحكم على الأداء.",
      discovery: "الفرصة الحالية في الاكتشاف: حسّن الوصول إلى المنيو ووضوح نقاط الدخول.",
      conversion: "الفرصة الحالية في التحويل: اجعل الإجراء المباشر مثل واتساب أو الطلب أوضح.",
      content: "الفرصة الحالية في المحتوى: حسّن اكتمال الأصناف والتصنيفات قبل اختبار الرسائل.",
      distribution: "الفرصة الحالية في التوزيع: ركّز على QR والمشاركة المحلية بعد وجود تفاعل أساسي.",
    },
    en: {
      baseline: "Build a baseline before judging performance.",
      discovery: "Current opportunity: improve menu discovery and entry points.",
      conversion: "Current opportunity: make high-intent actions such as WhatsApp or ordering clearer.",
      content: "Current opportunity: improve product/category completeness before testing messaging.",
      distribution: "Current opportunity: scale QR and local distribution after core engagement exists.",
    },
  }[lang];

  return (
    <section className="grid gap-4 rounded-2xl border border-line bg-sand/20 p-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[.16em] text-accent">{lang === "ar" ? "مسار النمو" : "Growth loop"}</p>
        <h2 className="mt-1 font-display text-xl font-semibold">{lang === "ar" ? "من الزيارة إلى الإجراء" : "From visit to action"}</h2>
        <p className="mt-1 text-sm text-muted">{opportunity[metrics.primaryOpportunity]}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <RatioCard label={lang === "ar" ? "مشاهدات لكل 100 زيارة" : "Product views / 100 visits"} metric={metrics.productInterest} />
        <RatioCard label={lang === "ar" ? "نقرات واتساب لكل 100 جلسة" : "WhatsApp clicks / 100 sessions"} metric={metrics.whatsappIntent} />
        <RatioCard label={lang === "ar" ? "الزيارات لكل 100 مسح QR" : "Visits / 100 QR scans"} metric={metrics.qrVisitRatio} />
        <RatioCard label={lang === "ar" ? "متوسط المشاهدات لكل جلسة" : "Views / session"} metric={{ numerator: analytics.productViews, denominator: analytics.uniqueSessions, per100: metrics.averageViewsPerSession }} suffix={lang === "ar" ? " مشاهدة" : " views"} />
      </div>
      <p className="text-xs leading-5 text-muted">{lang === "ar" ? "هذه نسب تشغيلية من إجمالي الأحداث، وليست نسب تحويل لمستخدمين فريدين؛ لأن مخطط الأحداث الحالي لا يملك عدد الجلسات الفريدة لكل نوع حدث." : "These are operational event ratios, not unique-user conversion rates; the current event model does not expose unique-session counts for every event type."}</p>
      {metrics.leadingProduct ? <p className="text-sm text-muted">{lang === "ar" ? "الأكثر مشاهدة" : "Top product"}: <strong className="text-ink">{lang === "ar" ? metrics.leadingProduct.nameAr : metrics.leadingProduct.nameEn || metrics.leadingProduct.nameAr}</strong></p> : null}
    </section>
  );
}

function GrowthStory({ analytics, lang }: { analytics: OwnerAnalytics; lang: "ar" | "en" }) {
  const metrics = buildGrowthMetrics(analytics);
  const cards = [
    {
      title: lang === "ar" ? "عمق التصفح" : "Browse depth",
      value: analytics.uniqueSessions > 0 ? `${metrics.averageViewsPerSession.toFixed(1)}×` : "—",
      body: lang === "ar" ? "متوسط مشاهدات المنتجات لكل جلسة. استخدمه لقياس قوة اكتشاف المنيو." : "Average product views per session. Use it as a menu-discovery signal.",
    },
    {
      title: lang === "ar" ? "أقوى نقطة جذب" : "Leading product",
      value: metrics.leadingProduct ? (lang === "ar" ? metrics.leadingProduct.nameAr : metrics.leadingProduct.nameEn || metrics.leadingProduct.nameAr) : "—",
      body: lang === "ar" ? "الصنف الأعلى مشاهدة في الفترة المحددة." : "Highest-viewed product in the selected period.",
    },
    {
      title: lang === "ar" ? "أقوى تصنيف" : "Leading category",
      value: metrics.leadingCategory ? (lang === "ar" ? metrics.leadingCategory.nameAr : metrics.leadingCategory.nameEn || metrics.leadingCategory.nameAr) : "—",
      body: lang === "ar" ? "التصنيف الأعلى نشاطاً وفق الأحداث المسجلة." : "Most active category from recorded events.",
    },
  ];
  return (
    <section className="grid gap-4 rounded-2xl border border-line p-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[.16em] text-accent">{lang === "ar" ? "قصة البيانات" : "Data story"}</p>
        <h2 className="mt-1 font-display text-xl font-semibold">{lang === "ar" ? "ماذا تقول الأرقام الآن؟" : "What the data says now"}</h2>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {cards.map((card) => (
          <article key={card.title} className="rounded-xl bg-sand/30 p-4">
            <p className="text-xs text-muted">{card.title}</p>
            <p className="mt-2 truncate font-display text-lg font-semibold" title={card.value}>{card.value}</p>
            <p className="mt-2 text-xs leading-5 text-muted">{card.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function VisibilityReadiness({ studio, analytics, lang }: { studio: StudioSnapshot; analytics: OwnerAnalytics; lang: "ar" | "en" }) {
  const tenant = studio.tenant;
  const branch = studio.branches.find((item) => item.isActive) ?? studio.branches[0];
  const checks = [
    { label: lang === "ar" ? "اسم المطعم" : "Restaurant name", ok: Boolean(tenant.nameAr.trim() || tenant.nameEn.trim()) },
    { label: lang === "ar" ? "المدينة" : "City", ok: Boolean(tenant.city.trim()) },
    { label: lang === "ar" ? "عنوان الفرع" : "Branch address", ok: Boolean(branch?.addressAr?.trim() || branch?.addressEn?.trim()) },
    { label: lang === "ar" ? "رقم الهاتف" : "Phone", ok: Boolean(branch?.phone?.trim()) },
    { label: lang === "ar" ? "رابط الخرائط" : "Maps link", ok: Boolean(branch?.mapsUrl?.trim()) },
    { label: lang === "ar" ? "واتساب" : "WhatsApp", ok: Boolean(tenant.whatsapp.trim()) },
    { label: lang === "ar" ? "إنستغرام" : "Instagram", ok: Boolean(tenant.instagramUrl.trim()) },
    { label: lang === "ar" ? "صور الهوية" : "Brand imagery", ok: Boolean(tenant.logoUrl.trim() || tenant.coverUrl.trim()) },
  ];
  const score = Math.round((checks.filter((check) => check.ok).length / checks.length) * 100);
  const missing = checks.filter((check) => !check.ok).map((check) => check.label);

  return (
    <section className="grid gap-4 rounded-2xl border border-line p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[.16em] text-accent">{lang === "ar" ? "الظهور المحلي" : "Local visibility"}</p>
          <h2 className="mt-1 font-display text-xl font-semibold">{lang === "ar" ? "جاهزية حضور المطعم" : "Restaurant presence readiness"}</h2>
          <p className="mt-1 text-sm text-muted">{lang === "ar" ? "فحص قائم على البيانات الموجودة فعلياً في حساب المطعم، وليس على افتراضات خارجية." : "A readiness check based only on verified restaurant data already in the account."}</p>
        </div>
        <div className="rounded-full border border-line px-4 py-2 text-sm font-semibold tabular">{score}%</div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {checks.map((check) => <div key={check.label} className="rounded-lg border border-line px-3 py-2 text-sm"><span aria-hidden="true" className="me-2">{check.ok ? "✓" : "○"}</span>{check.label}</div>)}
      </div>
      <div className="rounded-xl bg-sand/30 p-4 text-sm">
        {missing.length ? (
          <p>{lang === "ar" ? `أولوية التحسين: ${missing.join("، ")}.` : `Priority gaps: ${missing.join(", ")}.`}</p>
        ) : (
          <p>{lang === "ar" ? "البيانات الأساسية للحضور المحلي مكتملة وفق الحقول الحالية." : "Core local-presence fields are complete according to the current data model."}</p>
        )}
        <p className="mt-2 text-xs text-muted">{lang === "ar" ? `هذه الطبقة لا تدّعي ترتيب Google أو نتائج بحث فعلية. الزيارات المسجلة حالياً: ${analytics.visits}.` : `This does not claim Google ranking or live search performance. Recorded visits: ${analytics.visits}.`}</p>
      </div>
    </section>
  );
}

function ExperimentationBoard({ analytics, lang }: { analytics: OwnerAnalytics; lang: "ar" | "en" }) {
  const metrics = buildGrowthMetrics(analytics);
  const experiments = {
    discovery: {
      ar: "اختبر ترتيب التصنيفات أو إبراز الأصناف الأعلى اهتماماً لزيادة عمق التصفح.",
      en: "Test category ordering or stronger presentation of high-interest products to increase browse depth.",
    },
    conversion: {
      ar: "اختبر وضوح الإجراء المباشر في المناطق التي يصل إليها المستخدم بعد مشاهدة المنتج.",
      en: "Test clearer high-intent actions after a guest views a product.",
    },
    content: {
      ar: "اختبر اكتمال الوصف والصور في الأصناف الأعلى ظهوراً قبل تغيير الرسائل.",
      en: "Test richer descriptions and imagery on high-visibility products before changing messaging.",
    },
    distribution: {
      ar: "اختبر مصدر توزيع واحد في كل مرة، مثل QR أو رابط المشاركة، مع الحفاظ على نفس الفترة القياسية.",
      en: "Test one distribution source at a time, such as QR or shared links, using the same measurement window.",
    },
    baseline: {
      ar: "أنشئ خط أساس أولاً؛ لا تبدأ تجربة قبل توفر حجم أحداث كافٍ للمقارنة.",
      en: "Establish a baseline first; do not run an experiment until enough events exist for comparison.",
    },
  }[metrics.primaryOpportunity];

  return (
    <section className="grid gap-4 rounded-2xl border border-line p-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[.16em] text-accent">{lang === "ar" ? "التجارب" : "Experimentation"}</p>
        <h2 className="mt-1 font-display text-xl font-semibold">{lang === "ar" ? "اقتراح تجربة واحدة في كل مرة" : "One experiment at a time"}</h2>
        <p className="mt-1 text-sm text-muted">{lang === "ar" ? "الإطار يحدد فرضية ومؤشراً من الأحداث الموجودة؛ لا يختلق نتائج أو دلالة إحصائية." : "The framework defines a hypothesis and metric from existing events; it does not invent results or statistical significance."}</p>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <article className="rounded-xl border border-line p-4"><p className="text-xs text-muted">{lang === "ar" ? "الفرضية" : "Hypothesis"}</p><p className="mt-2 text-sm leading-6">{experiments[lang]}</p></article>
        <article className="rounded-xl border border-line p-4"><p className="text-xs text-muted">{lang === "ar" ? "المؤشر الأساسي" : "Primary metric"}</p><p className="mt-2 font-medium">{metrics.primaryOpportunity === "conversion" ? (lang === "ar" ? "نقرات واتساب / جلسات" : "WhatsApp clicks / sessions") : (lang === "ar" ? "مشاهدات المنتجات / الزيارات" : "Product views / visits")}</p></article>
        <article className="rounded-xl border border-line p-4"><p className="text-xs text-muted">{lang === "ar" ? "قاعدة القرار" : "Decision rule"}</p><p className="mt-2 text-sm leading-6">{lang === "ar" ? "سجّل الفرضية والفترة والنتيجة قبل الانتقال للتجربة التالية." : "Record the hypothesis, window, and outcome before moving to the next experiment."}</p></article>
      </div>
    </section>
  );
}

function RatioCard({ label, metric, suffix = "%" }: { label: string; metric: { numerator: number; denominator: number; per100: number }; suffix?: string }) {
  return <div className="rounded-xl border border-line bg-paper p-4"><p className="text-xs text-muted">{label}</p><p className="mt-1 font-display text-2xl tabular">{metric.denominator > 0 ? `${metric.per100.toFixed(1)}${suffix}` : "—"}</p><p className="mt-1 text-xs text-muted tabular" dir="ltr">{metric.numerator} / {metric.denominator}</p></div>;
}

function Stat({ label, value }: { label: string; value: number | string }) { return <div className="rounded-xl border border-line p-4"><p className="text-xs text-muted">{label}</p><p className="mt-1 font-display text-2xl tabular">{value}</p></div>; }

function Rank({ title, rows, lang }: { title: string; rows: Array<{ id: string; nameAr: string; nameEn: string; count: number }>; lang: "ar" | "en" }) {
  if (!rows.length) return null;
  const max = Math.max(...rows.map((r) => r.count), 1);
  return <section className="grid gap-3 rounded-xl border border-line p-5"><h2 className="font-medium">{title}</h2><ul className="grid gap-2">{rows.map((r) => <li key={r.id} className="grid gap-1"><div className="flex justify-between text-sm"><span>{lang === "ar" ? r.nameAr : r.nameEn || r.nameAr}</span><span className="tabular text-muted">{r.count}</span></div><div className="h-1.5 overflow-hidden rounded-full bg-sand"><div className="h-full bg-accent" style={{ width: `${(r.count / max) * 100}%` }} /></div></li>)}</ul></section>;
}

function SimpleBars({ points }: { points: Array<{ label: string; value: number }> }) {
  const max = Math.max(...points.map((p) => p.value), 1);
  return <div className="flex h-32 items-end gap-1">{points.map((p) => <div key={p.label} className="grid min-w-0 flex-1 justify-items-center gap-1"><div className="w-full rounded-t-sm bg-accent" style={{ height: `${(p.value / max) * 100}%` }} /><span className="text-xs text-muted">{p.label}</span></div>)}</div>;
}
