import { createFileRoute } from "@tanstack/react-router";
import { StudioPerformanceTabs } from "@/components/studio-performance-tabs";
import { MenuReportView } from "@/components/menu-report";
import { useEffect, useMemo, useState } from "react";
import { Check, Copy, MessageCircle, Printer, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ErrorState, LoadingState } from "@/components/state-panel";
import { useLang } from "@/lib/lang";
import { getOwnerAnalytics } from "@/lib/menu/owner";
import { useStudio } from "@/lib/menu/studio";
import { buildMenuReport, reportToText, type MenuReport } from "@/lib/menu/reports";
import { buildWhatsAppShareUrl, generateWhatsAppReportMessage } from "@/lib/menu/ai-whatsapp";
import type { OwnerAnalytics, StudioSnapshot } from "@/lib/menu/types";

// The share contract intentionally remains WhatsApp click-to-chat: https://wa.me/?text=
// Recipient selection is always left to the owner inside WhatsApp.

export const Route = createFileRoute("/studio/reports")({ component: ReportsPage });

type State = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; report: MenuReport };
type WhatsAppState = { status: "idle" | "loading" | "ready" | "error"; message?: string; copied?: boolean; opened?: boolean };

function ReportsPage() {
  const { lang } = useLang();
  const { snapshot } = useStudio();
  const [days, setDays] = useState<7 | 30>(7);
  const [state, setState] = useState<State>({ status: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const [waState, setWaState] = useState<WhatsAppState>({ status: "idle" });

  const load = () => {
    setRefreshing(true);
    getOwnerAnalytics({ data: { days } })
      .then((analytics) => {
        if (!analytics.ok) return setState({ status: "error", message: analytics.error });
        setState({ status: "ready", report: buildMenuReport(snapshot as StudioSnapshot, analytics.data as OwnerAnalytics) });
        setWaState({ status: "idle" });
      })
      .catch((error: unknown) => setState({ status: "error", message: error instanceof Error ? error.message : (lang === "ar" ? "تعذر إنشاء التقرير" : "Unable to create report") }))
      .finally(() => setRefreshing(false));
  };

  useEffect(() => { load(); }, [days]);

  const text = useMemo(() => state.status === "ready" ? reportToText(state.report, lang) : "", [state, lang]);
  const print = () => window.print();

  const copyMessage = async (message: string) => {
    try {
      await navigator.clipboard.writeText(message);
      setWaState((current) => ({ ...current, copied: true }));
      return true;
    } catch {
      return false;
    }
  };

  const shareWhatsApp = async () => {
    if (state.status !== "ready" || waState.status === "loading") return;
    setWaState({ status: "loading" });
    const result = await generateWhatsAppReportMessage({ data: { reportText: text, lang } });
    if (!result.ok) {
      setWaState({ status: "error", message: result.error });
      return;
    }

    const message = result.data.message;
    const shareUrl = buildWhatsAppShareUrl(message);
    const copied = await copyMessage(message);
    let opened = false;
    try {
      const popup = window.open(shareUrl, "_blank", "noopener,noreferrer");
      opened = popup !== null;
    } catch {
      opened = false;
    }
    setWaState({ status: "ready", message, copied, opened });
  };

  return <div className="mx-auto grid max-w-5xl gap-6 pb-10">
    <div className="rpt-no-print"><StudioPerformanceTabs active="report" /></div>
    <header className="rpt-no-print flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between print:hidden">
      <div>
        <div className="flex items-center gap-2 text-accent"><Sparkles className="size-4" /><span className="text-xs font-semibold uppercase tracking-[.18em]">{lang === "ar" ? "من التحليلات" : "From Analytics"}</span></div>
        <h1 className="mt-2 font-display text-3xl font-semibold tracking-tight">{lang === "ar" ? "التقرير الاحترافي" : "Professional report"}</h1>
        <p className="mt-1 max-w-2xl text-sm leading-6 text-muted">{lang === "ar" ? "ملخص منظم لحالة القائمة والنشاط المسجل، جاهز للمراجعة والطباعة والمشاركة." : "A structured summary of menu health and recorded activity, ready for review, printing, and sharing."}</p>
      </div>
      <div className="flex gap-2"><Button type="button" size="sm" variant={days === 7 ? "solid" : "outline"} onClick={() => setDays(7)}>7 {lang === "ar" ? "أيام" : "days"}</Button><Button type="button" size="sm" variant={days === 30 ? "solid" : "outline"} onClick={() => setDays(30)}>30 {lang === "ar" ? "يومًا" : "days"}</Button></div>
    </header>

    {state.status === "loading" ? <LoadingState /> : null}
    {state.status === "error" ? <ErrorState message={state.message} /> : null}
    {state.status === "ready" ? <ReportContent report={state.report} lang={lang} text={text} onPrint={print} onWhatsApp={shareWhatsApp} onCopy={copyMessage} onRefresh={load} refreshing={refreshing} waState={waState} /> : null}
  </div>;
}

function ReportContent({ report, lang, onPrint, onWhatsApp, onCopy, onRefresh, refreshing, waState }: { report: MenuReport; lang: "ar" | "en"; text: string; onPrint: () => void; onWhatsApp: () => void; onCopy: (message: string) => Promise<boolean>; onRefresh: () => void; refreshing: boolean; waState: WhatsAppState }) {
  const handleCopy = async () => {
    if (!waState.message) return;
    await onCopy(waState.message);
  };
  return <>
    <MenuReportView report={report} lang={lang} />
    <section className="grid gap-4 rounded-3xl border border-line bg-paper p-5 rpt-no-print print:hidden">
      <div><p className="text-xs font-semibold uppercase tracking-[.16em] text-accent">{lang === "ar" ? "المشاركة" : "Sharing"}</p><h2 className="mt-1 font-semibold">{lang === "ar" ? "واتساب — راجع ثم شارك" : "WhatsApp — review, then share"}</h2><p className="mt-1 max-w-2xl text-sm leading-6 text-muted">{lang === "ar" ? "أنشئ رسالة مختصرة مبنية على التقرير نفسه. ستظهر الرسالة للمراجعة أولًا، ويمكنك نسخها أو فتح واتساب واختيار المستلم بنفسك." : "Create a concise message from the same report. Review it first, then copy it or open WhatsApp and choose the recipient yourself."}</p></div>
      <div className="flex flex-wrap gap-2"><Button type="button" onClick={onWhatsApp} disabled={waState.status === "loading"}><MessageCircle className="size-4" />{waState.status === "loading" ? (lang === "ar" ? "جاري إنشاء الرسالة…" : "Generating…") : (lang === "ar" ? "إنشاء رسالة واتساب" : "Generate WhatsApp message")}</Button><Button type="button" variant="outline" onClick={onPrint}><Printer className="size-4" />{lang === "ar" ? "طباعة / حفظ PDF" : "Print / Save PDF"}</Button><Button type="button" variant="ghost" onClick={onRefresh} disabled={refreshing}><RefreshCw className={`size-4 ${refreshing ? "animate-spin" : ""}`} />{lang === "ar" ? "تحديث" : "Refresh"}</Button></div>
      {waState.status === "ready" && waState.message ? <div className="grid gap-3 rounded-2xl border border-line bg-sand/40 p-4"><div className="flex flex-wrap items-center gap-2"><div className="flex items-center gap-2 text-sm font-medium"><Check className="size-4 text-good" />{waState.opened ? (lang === "ar" ? "تم فتح واتساب" : "WhatsApp opened") : (lang === "ar" ? "الرسالة جاهزة" : "Message ready")}</div>{waState.copied ? <span className="text-xs text-muted">{lang === "ar" ? "· تم نسخ الرسالة" : "· Message copied"}</span> : null}</div><p className="max-h-56 overflow-auto whitespace-pre-wrap rounded-xl border border-line bg-paper p-3 text-sm leading-6 text-muted">{waState.message}</p><div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" className="min-h-11" onClick={handleCopy}><Copy className="size-4" />{waState.copied ? (lang === "ar" ? "تم النسخ" : "Copied") : (lang === "ar" ? "نسخ الرسالة" : "Copy message")}</Button><Button type="button" size="sm" className="min-h-11" onClick={onWhatsApp}><MessageCircle className="size-4" />{lang === "ar" ? "فتح واتساب مجددًا" : "Open WhatsApp again"}</Button></div></div> : null}
      {waState.status === "error" ? <p className="rounded-xl border border-danger/30 bg-danger/5 p-3 text-sm leading-6 text-danger">{waState.message}</p> : null}
    </section>
  </>;
}
