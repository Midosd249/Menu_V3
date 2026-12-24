import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ErrorState, LoadingState, SectionHeader } from "@/components/internal-design-system";
import type { MarketingFunnelEvent, MarketingFunnelSummary } from "@/lib/menu/marketing-funnel-core";
import { getMarketingFunnelSummary } from "@/lib/menu/marketing-funnel";

// Pre-signup half of the funnel (audit batch 3): anonymous first-party
// events from the marketing pages through workspace creation. Complements
// the activation funnel above, which starts at registration. No personal
// data exists in the underlying table — only hashed anonymous sessions.

const EVENT_LABELS: Record<MarketingFunnelEvent, string> = {
  page_view: "زيارة صفحة تسويقية",
  cta_click: "نقر زر البدء",
  managed_quote_click: "طلب عرض إعداد مُدار",
  live_menu_click: "فتح منيو حي",
  signup_view: "فتح صفحة التسجيل",
  signup_submitted: "إرسال نموذج التسجيل",
  signup_completed: "إكمال إنشاء الحساب",
  workspace_created: "إنشاء مساحة العمل",
};

const SOURCE_LABELS: Record<string, string> = {
  header: "الهيدر",
  hero_self: "أول شاشة — بنفسك",
  hero_managed: "أول شاشة — نجهّزه عنك",
  hero_demo: "أول شاشة — شاهد التجربة",
  pricing_plan: "بطاقات الأسعار",
  trust_managed: "قسم الثقة — مُدار",
  live_menu: "المنيوهات الحية",
  themes: "الثيمات",
  footer_cta: "دعوة أسفل الصفحة",
  onboarding_managed: "onboarding — مُدار",
};

export function MarketingFunnelPanel() {
  const [rangeDays, setRangeDays] = useState<7 | 30 | 90>(30);
  const [summary, setSummary] = useState<MarketingFunnelSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    getMarketingFunnelSummary({ data: { rangeDays } })
      .then((result) => {
        if (cancelled) return;
        if (!result.ok) setError(result.error);
        else setSummary(result.data);
      })
      .catch(() => {
        if (!cancelled) setError("تعذر تحميل قياس القمع التسويقي");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [rangeDays, reloadKey]);

  const maxSessions = summary ? Math.max(1, ...summary.stages.map((s) => s.sessions)) : 1;
  const empty = summary?.stages.every((s) => s.events === 0);

  return (
    <section className="rounded-2xl border border-line bg-paper p-4 md:col-span-2 xl:col-span-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <SectionHeader
          title="قمع التسويق قبل التسجيل"
          description="أحداث داخلية مجهولة الهوية من الصفحات التسويقية حتى إنشاء المساحة — بلا مزود خارجي وبلا بيانات شخصية (جلسات عشوائية مهشّرة فقط). يكمل قمع التفعيل الذي يبدأ من التسجيل."
        />
        <div className="flex gap-1" role="group" aria-label="النطاق الزمني لقمع التسويق">
          {([7, 30, 90] as const).map((days) => (
            <Button
              key={days}
              variant={rangeDays === days ? "default" : "outline"}
              size="sm"
              aria-pressed={rangeDays === days}
              onClick={() => setRangeDays(days)}
            >
              آخر {days} يوماً
            </Button>
          ))}
        </div>
      </div>

      {error ? (
        <div className="mt-4">
          <ErrorState title="تعذر تحميل قياس القمع التسويقي" message={error} action={<Button variant="outline" onClick={() => setReloadKey((k) => k + 1)}>إعادة المحاولة</Button>} />
        </div>
      ) : loading && !summary ? (
        <div className="mt-4">
          <LoadingState label="جارٍ تحميل قياس القمع التسويقي…" />
        </div>
      ) : summary ? (
        <>
          {empty ? (
            <p className="mt-4 rounded-xl border border-dashed border-line p-4 text-sm text-muted">
              لا أحداث مسجلة في هذا النطاق بعد. يبدأ القياس بعد تطبيق هجرة قاعدة البيانات ونشر هذا التحديث.
            </p>
          ) : null}
          <div className="mt-4 grid gap-2">
            {summary.stages.map((stage) => (
              <div key={stage.event} className="grid gap-2 rounded-xl border border-line px-3 py-2.5 sm:grid-cols-[190px_minmax(0,1fr)_auto] sm:items-center">
                <span className="text-sm font-medium">{EVENT_LABELS[stage.event]}</span>
                <span className="h-3 overflow-hidden rounded-full bg-sand" aria-hidden="true">
                  <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.round((stage.sessions / maxSessions) * 100)}%` }} />
                </span>
                <span className="text-sm tabular">
                  <strong>{stage.sessions.toLocaleString("ar-SA")}</strong>
                  <span className="text-muted">
                    {" "}جلسة · {stage.events.toLocaleString("ar-SA")} حدث
                    {stage.shareOfPageViewSessions !== null && stage.event !== "page_view"
                      ? ` · ${Math.round(stage.shareOfPageViewSessions * 100)}٪ من جلسات الزيارة`
                      : ""}
                  </span>
                </span>
              </div>
            ))}
          </div>
          {summary.ctaSources.length ? (
            <p className="mt-3 text-xs leading-5 text-muted">
              مصادر النقر:{" "}
              {summary.ctaSources
                .map((entry) => `${SOURCE_LABELS[entry.source] ?? entry.source} (${entry.sessions.toLocaleString("ar-SA")} جلسة)`)
                .join(" · ")}
            </p>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
