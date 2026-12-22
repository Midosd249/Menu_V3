import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { ErrorState, LoadingState, SectionHeader } from "@/components/internal-design-system";
import { cn } from "@/lib/utils";
import type { ActivationFunnel, FunnelRangeDays, FunnelStageId } from "@/lib/menu/activation-funnel";
import { getPlatformActivationFunnel } from "@/lib/menu/platform-activation-funnel";

const STAGE_LABELS: Record<FunnelStageId, string> = {
  registered: "سجّل",
  workspace: "أنشأ مساحة",
  firstProduct: "أضاف أول صنف",
  published: "نشر المنيو",
  paid: "اشتراك مدفوع نشط",
};

const RANGES: Array<{ value: FunnelRangeDays; label: string }> = [
  { value: 30, label: "آخر 30 يوماً" },
  { value: 90, label: "آخر 90 يوماً" },
  { value: null, label: "الكل" },
];

function percent(value: number | null): string {
  return value === null ? "—" : `${Math.round(value * 100)}٪`;
}

function medianLabel(hours: number | null): string {
  if (hours === null) return "غير قابل للاشتقاق";
  if (hours < 1) return `وسيط ${Math.max(1, Math.round(hours * 60))} دقيقة من المرحلة السابقة`;
  if (hours < 48) return `وسيط ${hours.toFixed(hours < 10 ? 1 : 0)} ساعة من المرحلة السابقة`;
  return `وسيط ${(hours / 24).toFixed(1)} يوم من المرحلة السابقة`;
}

export function ActivationFunnelPanel() {
  const [rangeDays, setRangeDays] = useState<FunnelRangeDays>(90);
  const [funnel, setFunnel] = useState<ActivationFunnel | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    getPlatformActivationFunnel({ data: { rangeDays } })
      .then((result) => {
        if (cancelled) return;
        if (!result.ok) setError(result.error);
        else setFunnel(result.data);
      })
      .catch(() => {
        if (!cancelled) setError("تعذر تحميل قمع التفعيل");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [rangeDays, reloadKey]);

  const maxCount = funnel ? Math.max(1, ...funnel.stages.map((stage) => stage.count)) : 1;
  const biggestLeak = funnel ? funnel.stages.reduce((worst, stage) => stage.droppedFromPrevious > (worst?.droppedFromPrevious ?? 0) ? stage : worst, null as (typeof funnel.stages)[number] | null) : null;

  return (
    <section className="rounded-2xl border border-line bg-paper p-4 md:col-span-2 xl:col-span-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <SectionHeader
          title="قمع التفعيل"
          description="أعداد مجمعة فقط، مشتقة من بيانات الحسابات الحالية دون جدول أحداث. تُستبعد حسابات مالك المنصة والمحظورون والمدعوون كأعضاء فقط، لذا قد يختلف الإجمالي عن متابعة التفعيل التي تشمل المدعوين أصحاب المساحات."
        />
        <div className="flex gap-1" role="group" aria-label="النطاق الزمني لقمع التفعيل">
          {RANGES.map((range) => (
            <Button
              key={range.label}
              variant={rangeDays === range.value ? "default" : "outline"}
              size="sm"
              aria-pressed={rangeDays === range.value}
              onClick={() => setRangeDays(range.value)}
            >
              {range.label}
            </Button>
          ))}
        </div>
      </div>

      {error ? (
        <div className="mt-4">
          <ErrorState title="تعذر تحميل قمع التفعيل" message={error} action={<Button variant="outline" onClick={() => setReloadKey((k) => k + 1)}>إعادة المحاولة</Button>} />
        </div>
      ) : loading && !funnel ? (
        <div className="mt-4">
          <LoadingState label="جارٍ تحميل قمع التفعيل…" />
        </div>
      ) : funnel ? (
        <>
          {funnel.cohortSize === 0 ? <p className="mt-4 rounded-xl border border-dashed border-line p-4 text-sm text-muted">لا حسابات مسجلة في هذا النطاق بعد — جرّب نطاقاً أوسع.</p> : null}
          <div className="mt-4 grid gap-2">
            {funnel.stages.map((stage) => (
              <div
                key={stage.id}
                data-biggest-leak={biggestLeak?.id === stage.id || undefined}
                className={cn("grid gap-2 rounded-xl border px-3 py-2.5 sm:grid-cols-[150px_minmax(0,1fr)_auto] sm:items-center", biggestLeak?.id === stage.id ? "border-bad/50 bg-bad/5" : "border-line")}
              >
                <span className="text-sm font-medium">{STAGE_LABELS[stage.id]}{biggestLeak?.id === stage.id ? <span className="ms-2 rounded-full bg-bad/10 px-2 py-0.5 text-[11px] font-semibold text-bad">أكبر تسرب</span> : null}</span>
                <span className="h-3 overflow-hidden rounded-full bg-sand" aria-hidden="true">
                  <span
                    className={cn("block h-full rounded-full", biggestLeak?.id === stage.id ? "bg-bad" : "bg-accent", loading && "opacity-50")}
                    style={{ width: `${Math.round((stage.count / maxCount) * 100)}%` }}
                  />
                </span>
                <span className="text-sm tabular">
                  <strong>{stage.count.toLocaleString("ar-SA")}</strong>
                  {stage.id !== "registered" ? (
                    <span className="text-muted">
                      {" "}· {percent(stage.conversionFromPrevious)} من السابقة
                      {stage.droppedFromPrevious > 0
                        ? ` · توقف ${stage.droppedFromPrevious.toLocaleString("ar-SA")}`
                        : ""}
                    </span>
                  ) : null}
                </span>
                <span className="text-xs text-muted sm:col-start-2">
                  {stage.id === "registered"
                    ? `حجم المجموعة في النطاق: ${funnel.cohortSize.toLocaleString("ar-SA")} حساباً`
                    : `${percent(stage.conversionFromRegistered)} من كل المسجلين · ${medianLabel(stage.medianHoursFromPrevious)}`}
                </span>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs leading-5 text-muted">
            مؤشر جانبي: وثّق الإيميل {funnel.emailVerifiedCount.toLocaleString("ar-SA")} من {funnel.cohortSize.toLocaleString("ar-SA")} حساباً. التوثيق ليس شرطاً لإنشاء مساحة، لذا لا يظهر كمرحلة في القمع حتى لا تتجاوز النسب 100٪.
          </p>
          <p className="mt-3 text-xs leading-5 text-muted">
            زمن الانتقال الوسيط محسوب فقط حيث توجد طوابع زمنية حقيقية (التسجيل ← إنشاء المساحة ← أول صنف).
            توثيق الإيميل والنشر والاشتراك المدفوع حالات حالية بلا طابع زمني محفوظ، فزمنها غير قابل للاشتقاق حالياً.
            «اشتراك مدفوع» يعني اشتراكاً نشطاً على باقة مدفوعة الآن، لا تاريخ دفع سابق.
          </p>
        </>
      ) : null}
    </section>
  );
}
