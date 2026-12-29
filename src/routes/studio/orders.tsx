import { forwardRef, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Archive, ArchiveRestore, ArrowLeft, ArrowRight, CheckCircle2, Clock3, ExternalLink, PackageCheck, Phone, RefreshCw, Search, ShieldAlert, Timer, UserRound, XCircle } from "lucide-react";
import { createFileRoute, useNavigate, useRouterState } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { OrderReceiptButton } from "@/components/order-receipt";
import { Input } from "@/components/ui/input";
import { useLang } from "@/lib/lang";
import { archiveOrder, archiveTerminalOrders, canArchiveOrder, extendOrderPreparation, getOrdersDashboard, ORDER_STATUSES, restoreOrder, updateOrderStatus, type AdminOrder, type OrdersView, type OrderStatus, type OrdersDashboard } from "@/lib/menu/orders";
import { PREPARATION_DURATION_PRESETS, CUSTOM_PREPARATION_DURATION_MINUTES } from "@/lib/menu/order-preparation";
import {
  formatEtaState,
  formatItemCount,
  formatRelativeAge,
  getEtaState,
  LAST_PREPARATION_MINUTES_KEY,
  NEW_ORDER_WAIT_WARNING_MINUTES,
  orderAgeMinutes,
  ORDERS_POLL_INTERVAL_MS,
  parseRememberedPreparationMinutes,
  sortOrdersByPriority,
} from "@/lib/menu/order-peak";
import { getOrderStatusPresentation } from "@/lib/menu/order-status-presentation";
import { OrderStatusBadge } from "@/components/order-status-badge";
import { buildOrderContact, buildOrderWhatsAppUrl } from "@/lib/menu/order-contact";
import { t } from "@/lib/menu/i18n";
import { cn } from "@/lib/utils";
import { useStudio } from "@/lib/menu/studio";
import { MessyOrderPanel } from "@/components/studio/ai-ui-panels";

export const Route = createFileRoute("/studio/orders")({ component: OrdersPage });

type Copy = { ar: string; en: string };
const C: Record<string, Copy> = {
  eyebrow: { ar: "مساحة تشغيل الطلبات", en: "Order operations" },
  title: { ar: "الطلبات", en: "Orders" },
  intro: { ar: "راجع الطلبات واتخذ الإجراء التالي بسرعة، مع الحفاظ على بيانات الطلب كما سُجلت فعلياً.", en: "Review orders and take the next operational action without changing recorded order data." },
  refresh: { ar: "تحديث", en: "Refresh" },
  all: { ar: "كل الطلبات", en: "All orders" },
  new: { ar: "جديدة", en: "New" },
  active: { ar: "نشطة", en: "Active" },
  completed: { ar: "مكتملة", en: "Completed" },
  search: { ar: "اسم العميل أو الجوال أو رقم الطلب", en: "Customer, phone, or order number" },
  allStatus: { ar: "كل الحالات", en: "All statuses" },
  empty: { ar: "لا توجد طلبات لهذا النشاط حتى الآن.", en: "No orders are available for this business yet." },
  emptyFiltered: { ar: "لا توجد طلبات مطابقة للبحث أو الفلتر الحالي.", en: "No orders match the current search or filter." },
  clearFilters: { ar: "مسح البحث والفلتر", en: "Clear search and filter" },
  loading: { ar: "جارٍ تحميل الطلبات…", en: "Loading orders…" },
  select: { ar: "اختر طلباً لعرض تفاصيله.", en: "Select an order to view its details." },
  customer: { ar: "العميل", en: "Customer" },
  branch: { ar: "الفرع", en: "Branch" },
  table: { ar: "الطاولة", en: "Table" },
  source: { ar: "المصدر", en: "Source" },
  created: { ar: "تاريخ الإنشاء", en: "Created" },
  contact: { ar: "تواصل مع العميل", en: "Contact customer" },
  phone: { ar: "الجوال", en: "Phone" },
  email: { ar: "البريد الإلكتروني", en: "Email" },
  total: { ar: "الإجمالي", en: "Total" },
  notes: { ar: "ملاحظات الطلب", en: "Order notes" },
  items: { ar: "الأصناف", en: "Items" },
  change: { ar: "تغيير الحالة", en: "Change status" },
  apply: { ar: "تطبيق الحالة", en: "Apply status" },
  cancel: { ar: "إلغاء الطلب", en: "Cancel order" },
  preparation: { ar: "مدة التحضير", en: "Preparation time" },
  minutes: { ar: "دقيقة", en: "min" },
  custom: { ar: "مدة مخصصة", en: "Custom duration" },
  customHint: { ar: "من 1 إلى 120 دقيقة، بالدقائق الكاملة", en: "1–120 whole minutes" },
  eta: { ar: "الوقت المتوقع للجهوزية", en: "Estimated ready" },
  choosePreparation: { ar: "اختر مدة التحضير قبل تأكيد الطلب.", en: "Choose a preparation time before confirming the order." },
  rememberedPreparation: { ar: "آخر مدة استخدمتها محددة مسبقاً — يمكنك تغييرها.", en: "Your last used duration is preselected — you can change it." },
  invalidPreparation: { ar: "أدخل مدة صحيحة من 1 إلى 120 دقيقة.", en: "Enter a valid whole-minute duration from 1 to 120." },
  extend: { ar: "تمديد التحضير 5 دقائق", en: "Extend preparation by 5 min" },
  extended: { ar: "تم تمديد وقت الجهوزية المتوقع 5 دقائق.", en: "Estimated ready time extended by 5 minutes." },
  confirmCancel: { ar: "تأكيد إلغاء الطلب؟", en: "Cancel this order?" },
  cancelBody: { ar: "سيتم تسجيل الحالة كملغاة عبر مسار الحالة الموجود في النظام.", en: "The order will be recorded as cancelled through the existing status path." },
  keep: { ar: "العودة", en: "Keep order" },
  confirm: { ar: "تأكيد", en: "Confirm" },
  whatsapp: { ar: "واتساب", en: "WhatsApp" },
  call: { ar: "اتصال", en: "Call" },
  noPhone: { ar: "لا يوجد رقم جوال صالح للتواصل مع العميل.", en: "No valid customer phone number is available." },
  noNotes: { ar: "لا توجد ملاحظات مسجلة لهذا الطلب.", en: "No order notes are recorded." },
  back: { ar: "العودة إلى قائمة الطلبات", en: "Back to orders" },
  customerFallback: { ar: "عميل", en: "Customer" },
  itemFallback: { ar: "صنف", en: "Item" },
  next: { ar: "الإجراء التالي", en: "Next action" },
  autoRefreshFailed: { ar: "تعذر التحديث التلقائي — تُعرض آخر بيانات محملة.", en: "Auto-refresh failed — showing the last loaded data." },
  sending: { ar: "جارٍ الإرسال…", en: "Sending…" },
  tabActive: { ar: "الطلبات", en: "Orders" },
  tabArchived: { ar: "الأرشيف", en: "Archive" },
  archive: { ar: "أرشفة الطلب", en: "Archive order" },
  restore: { ar: "استرجاع من الأرشيف", en: "Restore from archive" },
  archivedOn: { ar: "مؤرشف منذ", en: "Archived on" },
  archiveHint: { ar: "الأرشفة تُخفي الطلب المنتهي من القائمة التشغيلية فقط؛ يبقى سجله وأصنافه ويظل محسوباً في تحليلات القيمة والاحتفاظ، ويمكن استرجاعه من تبويب الأرشيف في أي وقت. لا حذف نهائياً.", en: "Archiving only hides this finished order from the operational list; its record and items stay, it still counts in value and retention analytics, and it can be restored from the Archive tab anytime. Nothing is permanently deleted." },
  confirmArchive: { ar: "أرشفة هذا الطلب المنتهي؟", en: "Archive this finished order?" },
  archiveDone: { ar: "تمت أرشفة الطلب", en: "Archived order" },
  restoreDone: { ar: "تم استرجاع الطلب إلى القائمة", en: "Restored order to the list" },
  emptyArchived: { ar: "لا توجد طلبات مؤرشفة بعد. الطلبات المكتملة أو الملغاة التي تؤرشفها تظهر هنا ويمكن استرجاعها.", en: "No archived orders yet. Completed or cancelled orders you archive appear here and can be restored." },
  bulkArchive: { ar: "أرشفة المنتهية الأقدم من 30 يوماً", en: "Archive finished orders older than 30 days" },
  confirmBulk: { ar: "سيتم إخفاؤها من القائمة التشغيلية مع بقائها في الأرشيف والتحليلات، ويمكن استرجاع أي منها. الطلبات الحية لا تُمس.", en: "They will leave the operational list but stay in the archive and analytics, and any of them can be restored. Live orders are never touched." },
  bulkDone: { ar: "تمت أرشفة طلبات منتهية قديمة:", en: "Archived old finished orders:" },
};
const text = (v: Copy, lang: "ar" | "en") => t(v, lang);
const statusText = (status: OrderStatus, lang: "ar" | "en") => {
  const presentation = getOrderStatusPresentation(status);
  return presentation ? text(presentation.label, lang) : status;
};
const NEXT: Partial<Record<OrderStatus, OrderStatus>> = { new: "confirmed", confirmed: "preparing", preparing: "ready", ready: "completed" };
const NEXT_LABEL: Record<OrderStatus, Copy> = {
  new: { ar: "تأكيد الطلب", en: "Confirm order" },
  confirmed: { ar: "بدء التحضير", en: "Start preparing" },
  preparing: { ar: "تحديد كجاهز", en: "Mark ready" },
  ready: { ar: "إتمام / تسليم الطلب", en: "Complete / hand over" },
  completed: { ar: "عرض تفاصيل الطلب", en: "View order details" },
  cancelled: { ar: "عرض تفاصيل الطلب", en: "View order details" },
};
const empty: OrdersDashboard = { total: 0, newCount: 0, activeCount: 0, completedCount: 0, cancelledCount: 0, archivedCount: 0, bulkArchivableCount: 0, orders: [] };

function money(value: number, currency: string, lang: "ar" | "en") {
  const n = new Intl.NumberFormat(lang === "ar" ? "ar-SA-u-nu-latn" : "en-SA", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
  return lang === "ar" ? `${n} ر.س` : `${currency} ${n}`;
}
// Latin digits and the Gregorian calendar everywhere, matching money/KPIs.
function date(value: string, lang: "ar" | "en") {
  try {
    return new Intl.DateTimeFormat(lang === "ar" ? "ar-SA-u-nu-latn-ca-gregory" : "en-SA", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
  } catch {
    return value;
  }
}
function source(value: string, lang: "ar" | "en") {
  const map: Record<string, Copy> = {
    web: { ar: "المنيو", en: "Menu" },
    whatsapp: { ar: "واتساب", en: "WhatsApp" },
    manual: { ar: "يدوي", en: "Manual" },
    qr: { ar: "QR", en: "QR" },
  };
  return text(map[value] ?? { ar: value, en: value }, lang);
}

type Feedback = { kind: "success" | "error"; message: string; orderId: string };

function OrdersPage() {
  const { lang } = useLang();
  const navigate = useNavigate();
  const searchStr = useRouterState({ select: (s) => s.location.searchStr });
  const orderId = useMemo(() => new URLSearchParams(searchStr).get("order"), [searchStr]);
  const [data, setData] = useState(empty);
  const [status, setStatus] = useState<OrderStatus | "all">("all");
  const [view, setView] = useState<OrdersView>("active");
  const [notice, setNotice] = useState<Feedback | null>(null);
  const [confirmBulk, setConfirmBulk] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<AdminOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshError, setRefreshError] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [appliedFilter, setAppliedFilter] = useState<{ status: OrderStatus | "all"; q: string; view: OrdersView }>({ status: "all", q: "", view: "active" });
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [now, setNow] = useState(() => new Date());
  const detailRef = useRef<HTMLElement | null>(null);
  const listRef = useRef<HTMLElement | null>(null);
  const requestSeq = useRef(0);
  const inFlight = useRef(false);
  const pendingRef = useRef<string | null>(null);
  pendingRef.current = pendingAction;

  // Silent loads (poll / focus / filter change after first load) keep the
  // current list, selection, search and filter untouched — no flicker, and a
  // failed poll never wipes what is on screen.
  const load = useCallback(async (silent: boolean) => {
    if (silent && inFlight.current) return;
    const seq = ++requestSeq.current;
    inFlight.current = true;
    if (!silent) {
      setLoading(true);
      setError("");
    }
    try {
      const r = await getOrdersDashboard({ data: { status: status === "all" ? undefined : status, q: query.trim() || undefined, view } });
      if (seq !== requestSeq.current) return; // a newer request already won
      if (!r.ok) {
        if (silent) setRefreshError(true);
        else setError(r.error);
      } else {
        setData({ ...r.data, orders: sortOrdersByPriority(r.data.orders) });
        setAppliedFilter({ status, q: query.trim(), view });
        setHasLoaded(true);
        setRefreshError(false);
        if (!silent) setError("");
      }
    } catch (e) {
      if (seq !== requestSeq.current) return;
      if (silent) setRefreshError(true);
      else setError(e instanceof Error ? e.message : text(C.noPhone, lang));
    } finally {
      if (seq === requestSeq.current) {
        inFlight.current = false;
        if (!silent) setLoading(false);
      }
    }
  }, [status, query, view, lang]);

  const loadRef = useRef(load);
  loadRef.current = load;
  const hasLoadedRef = useRef(hasLoaded);
  hasLoadedRef.current = hasLoaded;

  useEffect(() => {
    const timer = window.setTimeout(() => void loadRef.current(hasLoadedRef.current), 180);
    return () => window.clearTimeout(timer);
  }, [status, query, view]);

  // Peak-hour freshness: poll while visible, refresh on focus/return, and
  // tick the age/ETA counters on the same cadence.
  useEffect(() => {
    const tick = () => {
      setNow(new Date());
      if (document.visibilityState !== "visible") return;
      if (pendingRef.current) return; // don't race an in-flight action
      void loadRef.current(true);
    };
    const interval = window.setInterval(tick, ORDERS_POLL_INTERVAL_MS);
    const onFocus = () => tick();
    const onVisibility = () => {
      if (document.visibilityState === "visible") tick();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // Keep the selected order open across refreshes and filter changes: update
  // it from fresh data when present, otherwise keep the last known copy.
  useEffect(() => {
    if (!orderId) {
      setSelected(null);
      return;
    }
    const fresh = data.orders.find((o) => o.id === orderId);
    if (fresh) setSelected(fresh);
    else setSelected((prev) => (prev?.id === orderId ? prev : null));
  }, [data.orders, orderId]);

  async function selectOrder(order: AdminOrder) {
    const current = Object.fromEntries(new URLSearchParams(searchStr).entries());
    await navigate({ search: { ...current, order:order.id } as never, replace: false });
    window.requestAnimationFrame(() => detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }
  async function back() {
    const current = Object.fromEntries(new URLSearchParams(searchStr).entries());
    delete current.order;
    await navigate({ search: current as never, replace: false });
    window.requestAnimationFrame(() => listRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  function mergeOrder(updated: AdminOrder) {
    setData((d) => ({ ...d, orders: sortOrdersByPriority(d.orders.map((o) => (o.id === updated.id ? updated : o))) }));
    setSelected(updated);
  }

  async function changeStatus(id: string, next: OrderStatus, preparationDurationMinutes?: number) {
    if (pendingRef.current) return;
    setPendingAction(`status:${next}`);
    setFeedback(null);
    try {
      const r = await updateOrderStatus({ data: { id, status: next, preparationDurationMinutes } });
      if (!r.ok) {
        setFeedback({ kind: "error", message: r.error, orderId: id });
        return;
      }
      mergeOrder(r.data);
      if (next === "confirmed" && preparationDurationMinutes != null) {
        try {
          window.localStorage.setItem(LAST_PREPARATION_MINUTES_KEY, String(preparationDurationMinutes));
        } catch {
          // Remembering the duration is best-effort only.
        }
      }
      setFeedback({
        kind: "success",
        orderId: id,
        message:
          lang === "ar"
            ? `تم تحديث الطلب #${r.data.orderNumber} إلى «${statusText(next, lang)}».`
            : `Order #${r.data.orderNumber} updated to “${statusText(next, lang)}”.`,
      });
    } catch (e) {
      setFeedback({ kind: "error", orderId: id, message: e instanceof Error ? e.message : text(C.noPhone, lang) });
    } finally {
      setPendingAction(null);
    }
  }

  async function extendPreparation(id: string) {
    if (pendingRef.current) return;
    setPendingAction("extend");
    setFeedback(null);
    try {
      const r = await extendOrderPreparation({ data: { id, minutes: 5 } });
      if (!r.ok) {
        setFeedback({ kind: "error", message: r.error, orderId: id });
        return;
      }
      mergeOrder(r.data);
      setFeedback({ kind: "success", orderId: id, message: text(C.extended, lang) });
    } catch (e) {
      setFeedback({ kind: "error", orderId: id, message: e instanceof Error ? e.message : text(C.noPhone, lang) });
    } finally {
      setPendingAction(null);
    }
  }

  async function archiveOne(order: AdminOrder) {
    if (pendingRef.current) return;
    setPendingAction("archive");
    setFeedback(null);
    try {
      const r = await archiveOrder({ data: { id: order.id } });
      if (!r.ok) {
        setFeedback({ kind: "error", message: r.error, orderId: order.id });
        return;
      }
      setData((d) => ({
        ...d,
        total: Math.max(0, d.total - 1),
        completedCount: order.status === "completed" ? Math.max(0, d.completedCount - 1) : d.completedCount,
        cancelledCount: order.status === "cancelled" ? Math.max(0, d.cancelledCount - 1) : d.cancelledCount,
        archivedCount: d.archivedCount + 1,
        orders: d.orders.filter((o) => o.id !== order.id),
      }));
      setNotice({ kind: "success", orderId: order.id, message: `${text(C.archiveDone, lang)} #${r.data.orderNumber}.` });
      await back();
      void loadRef.current(true);
    } catch (e) {
      setFeedback({ kind: "error", orderId: order.id, message: e instanceof Error ? e.message : text(C.noPhone, lang) });
    } finally {
      setPendingAction(null);
    }
  }

  async function restoreOne(order: AdminOrder) {
    if (pendingRef.current) return;
    setPendingAction("restore");
    setFeedback(null);
    try {
      const r = await restoreOrder({ data: { id: order.id } });
      if (!r.ok) {
        setFeedback({ kind: "error", message: r.error, orderId: order.id });
        return;
      }
      setData((d) => ({ ...d, archivedCount: Math.max(0, d.archivedCount - 1), orders: d.orders.filter((o) => o.id !== order.id) }));
      setNotice({ kind: "success", orderId: order.id, message: `${text(C.restoreDone, lang)} #${r.data.orderNumber}.` });
      await back();
      void loadRef.current(true);
    } catch (e) {
      setFeedback({ kind: "error", orderId: order.id, message: e instanceof Error ? e.message : text(C.noPhone, lang) });
    } finally {
      setPendingAction(null);
    }
  }

  async function bulkArchive() {
    if (pendingRef.current) return;
    setPendingAction("bulk-archive");
    setNotice(null);
    try {
      const r = await archiveTerminalOrders({ data: { olderThanDays: 30 } });
      if (!r.ok) {
        setNotice({ kind: "error", orderId: "bulk", message: r.error });
        return;
      }
      setConfirmBulk(false);
      setNotice({ kind: "success", orderId: "bulk", message: `${text(C.bulkDone, lang)} ${r.data.archivedCount}` });
      void loadRef.current(true);
    } catch (e) {
      setNotice({ kind: "error", orderId: "bulk", message: e instanceof Error ? e.message : text(C.noPhone, lang) });
    } finally {
      setPendingAction(null);
    }
  }

  const isFiltered = appliedFilter.status !== "all" || appliedFilter.q !== "";
  const showFilteredEmpty = hasLoaded && !data.orders.length && (appliedFilter.view === "archived" ? data.archivedCount > 0 : data.total > 0) && isFiltered;

  return (
    <main className="mx-auto grid min-w-0 max-w-7xl gap-5 py-4 lg:py-8">
      <header className="grid gap-4 rounded-3xl border border-line bg-paper p-5 md:p-7 lg:grid-cols-[1fr_auto] lg:items-end">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[.18em] text-accent">{text(C.eyebrow, lang)}</p>
          <h1 className="mt-2 font-display text-3xl font-semibold">{text(C.title, lang)}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">{text(C.intro, lang)}</p>
        </div>
        <div className="grid justify-items-start gap-1 lg:justify-items-end">
          <Button variant="outline" onClick={() => void load(false)} disabled={loading} aria-label={text(C.refresh, lang)}>
            <RefreshCw className={cn("size-4", loading && "animate-spin")} />
            {text(C.refresh, lang)}
          </Button>
          {refreshError ? <p role="status" className="text-xs text-bad">{text(C.autoRefreshFailed, lang)}</p> : null}
        </div>
      </header>
      <section aria-label={lang === "ar" ? "ملخص الطلبات" : "Orders summary"} className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi icon={<PackageCheck className="size-4" />} label={text(C.all, lang)} value={data.total} lang={lang} />
        <Kpi icon={<Clock3 className="size-4" />} label={text(C.new, lang)} value={data.newCount} lang={lang} />
        <Kpi icon={<Clock3 className="size-4" />} label={text(C.active, lang)} value={data.activeCount} lang={lang} />
        <Kpi icon={<CheckCircle2 className="size-4" />} label={text(C.completed, lang)} value={data.completedCount} lang={lang} />
      </section>
      <MessyOrderPanel />
      {error ? (
        <div role="alert" className="rounded-2xl border border-danger/40 bg-danger/10 p-4 text-sm">
          {error}
        </div>
      ) : null}
      <section ref={listRef} className="grid min-w-0 gap-4 rounded-3xl border border-line bg-sand/20 p-3 md:p-4 lg:grid-cols-[1.1fr_.9fr]">
        <div className="grid min-w-0 content-start gap-3" aria-busy={loading}>
          <div role="tablist" aria-label={text(C.title, lang)} className="grid grid-cols-2 gap-1 rounded-2xl border border-line bg-paper p-1">
            {(["active", "archived"] as OrdersView[]).map((v) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={view === v}
                onClick={() => {
                  setView(v);
                  setConfirmBulk(false);
                  void back();
                }}
                className={cn(
                  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-3 text-sm font-medium transition",
                  view === v ? "bg-ink text-paper" : "text-muted hover:bg-sand/40",
                )}
              >
                {v === "archived" ? <Archive className="size-4" /> : <PackageCheck className="size-4" />}
                {text(v === "archived" ? C.tabArchived : C.tabActive, lang)}
                {v === "archived" && data.archivedCount > 0 ? (
                  <span className="rounded-full bg-sand/60 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-ink" dir="ltr">{data.archivedCount}</span>
                ) : null}
              </button>
            ))}
          </div>
          {notice ? (
            <div role={notice.kind === "error" ? "alert" : "status"} className={cn("rounded-xl border p-3 text-sm", notice.kind === "error" ? "border-bad/50 bg-bad/10 text-bad" : "border-good/40 bg-good/10 text-good")}>
              {notice.message}
            </div>
          ) : null}
          {view === "active" && data.bulkArchivableCount > 0 ? (
            confirmBulk ? (
              <div className="grid gap-2 rounded-2xl border border-line bg-paper p-3">
                <p className="text-sm font-medium">
                  {text(C.bulkArchive, lang)} (<span dir="ltr">{data.bulkArchivableCount}</span>)
                </p>
                <p className="text-xs leading-5 text-muted">{text(C.confirmBulk, lang)}</p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" className="min-h-11" disabled={pendingAction !== null} onClick={() => setConfirmBulk(false)}>
                    {text(C.keep, lang)}
                  </Button>
                  <Button className="min-h-11" disabled={pendingAction !== null} onClick={() => void bulkArchive()}>
                    <Archive className="size-4" />
                    {pendingAction === "bulk-archive" ? text(C.sending, lang) : text(C.confirm, lang)}
                  </Button>
                </div>
              </div>
            ) : (
              <Button variant="outline" className="min-h-11 justify-start" disabled={pendingAction !== null} onClick={() => setConfirmBulk(true)}>
                <Archive className="size-4" />
                {text(C.bulkArchive, lang)} (<span dir="ltr">{data.bulkArchivableCount}</span>)
              </Button>
            )
          ) : null}
          <div className="grid min-w-0 gap-2 md:grid-cols-[1fr_190px]">
            <label className="relative min-w-0">
              <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <span className="sr-only">{text(C.search, lang)}</span>
              <Input className="ps-9" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={text(C.search, lang)} aria-label={text(C.search, lang)} />
            </label>
            <label className="grid min-w-0">
              <span className="sr-only">{text(C.allStatus, lang)}</span>
              <select aria-label={text(C.allStatus, lang)} value={status} onChange={(e) => setStatus(e.target.value as OrderStatus | "all")} className="h-11 min-w-0 rounded-md border border-line bg-paper px-3 text-sm">
                <option value="all">{text(C.allStatus, lang)}</option>
                {ORDER_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {statusText(s, lang)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {loading && !data.orders.length ? (
            <Empty text={text(C.loading, lang)} />
          ) : !data.orders.length ? (
            showFilteredEmpty ? (
              <div className="grid justify-items-center gap-3 rounded-2xl border border-dashed border-line p-10 text-center text-sm text-muted">
                <p>{text(C.emptyFiltered, lang)}</p>
                <Button
                  variant="outline"
                  className="min-h-11"
                  onClick={() => {
                    setQuery("");
                    setStatus("all");
                  }}
                >
                  {text(C.clearFilters, lang)}
                </Button>
              </div>
            ) : (
              <Empty text={text(view === "archived" ? C.emptyArchived : C.empty, lang)} />
            )
          ) : (
            data.orders.map((order) => (
              <OrderList key={order.id} order={order} selected={selected?.id === order.id} lang={lang} now={now} onSelect={() => void selectOrder(order)} />
            ))
          )}
        </div>
        <OrderDetail
          ref={detailRef}
          order={selected}
          lang={lang}
          now={now}
          pendingAction={pendingAction}
          feedback={feedback && selected && feedback.orderId === selected.id ? feedback : null}
          onBack={back}
          onStatus={changeStatus}
          onExtend={extendPreparation}
          onArchive={archiveOne}
          onRestore={restoreOne}
        />
      </section>
    </main>
  );
}

function Kpi({ icon, label, value, lang }: { icon: React.ReactNode; label: string; value: number; lang: "ar" | "en" }) {
  return (
    <div className="rounded-2xl border border-line bg-paper p-4">
      <span className="flex items-center gap-2 text-xs text-muted">
        {icon}
        {label}
      </span>
      <strong className="mt-1 block text-2xl tabular-nums" dir="ltr">
        {value.toLocaleString(lang === "ar" ? "ar-SA-u-nu-latn" : "en-SA")}
      </strong>
    </div>
  );
}
function Empty({ text: value }: { text: string }) {
  return <div className="rounded-2xl border border-dashed border-line p-10 text-center text-sm text-muted">{value}</div>;
}

function AgeEtaChips({ order, lang, now }: { order: AdminOrder; lang: "ar" | "en"; now: Date }) {
  const eta = getEtaState(order, now);
  const waitingTooLong = order.status === "new" && orderAgeMinutes(order.createdAt, now) >= NEW_ORDER_WAIT_WARNING_MINUTES;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <span
        className={cn(
          "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums",
          waitingTooLong ? "bg-bad/10 text-bad" : "bg-sand/60 text-muted",
        )}
      >
        <Clock3 className="size-3" />
        {formatRelativeAge(order.createdAt, now, lang)}
      </span>
      {eta.kind !== "none" ? (
        <span
          className={cn(
            "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] tabular-nums",
            eta.kind === "late" || eta.kind === "due" ? "bg-bad/10 font-semibold text-bad" : "bg-good/10 font-medium text-good",
          )}
        >
          <Timer className="size-3" />
          {formatEtaState(eta, lang)}
        </span>
      ) : null}
    </span>
  );
}

function OrderList({ order, selected, lang, now, onSelect }: { order: AdminOrder; selected: boolean; lang: "ar" | "en"; now: Date; onSelect: () => void }) {
  const customer = order.customerName || text(C.customerFallback, lang);
  const eta = getEtaState(order, now);
  const late = eta.kind === "late" || eta.kind === "due";
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "grid min-w-0 gap-2 rounded-2xl border bg-paper p-4 text-start transition",
        late ? "border-bad/60 bg-bad/5" : selected ? "border-ink bg-sand/40" : "border-line hover:bg-sand/40",
        late && selected && "ring-1 ring-ink",
      )}
    >
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0">
          <strong className="block break-words" dir="auto">
            #{order.orderNumber} · {customer}
          </strong>
          <p className="mt-1 truncate text-xs text-muted" dir="auto">
            {order.branchName} · <span dir="ltr">{order.customerPhone || "—"}</span>
          </p>
        </div>
        <OrderStatusBadge status={order.status} lang={lang} />
      </div>
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>
          {formatItemCount(order.itemCount, lang)} · <span dir="ltr">{money(order.total, order.currency, lang)}</span>
        </span>
        <AgeEtaChips order={order} lang={lang} now={now} />
      </div>
      <p className="text-[11px] text-muted" dir="ltr">
        {date(order.createdAt, lang)}
      </p>
      {order.archivedAt ? (
        <p className="inline-flex items-center gap-1 text-[11px] font-medium text-muted">
          <Archive className="size-3" />
          {text(C.archivedOn, lang)} <span dir="ltr">{date(order.archivedAt, lang)}</span>
        </p>
      ) : null}
    </button>
  );
}

const OrderDetail = forwardRef<
  HTMLElement,
  {
    order: AdminOrder | null;
    lang: "ar" | "en";
    now: Date;
    pendingAction: string | null;
    feedback: Feedback | null;
    onBack: () => Promise<void>;
    onStatus: (id: string, status: OrderStatus, preparationDurationMinutes?: number) => Promise<void>;
    onExtend: (id: string) => Promise<void>;
    onArchive: (order: AdminOrder) => Promise<void>;
    onRestore: (order: AdminOrder) => Promise<void>;
  }
>(({ order, lang, now, pendingAction, feedback, onBack, onStatus, onExtend, onArchive, onRestore }, ref) => {
  const { snapshot } = useStudio();
  void snapshot;
    const [confirmCancel, setConfirmCancel] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [prepMode, setPrepMode] = useState<"preset" | "custom">("preset");
  const [prepDuration, setPrepDuration] = useState<number | null>(null);
  const [customDuration, setCustomDuration] = useState("");
  const [remembered, setRemembered] = useState<number | null>(null);
  const busy = pendingAction !== null;

  // Preselect the last duration actually used, so confirming in a rush is
  // one tap; the operator can still change it before confirming.
  useEffect(() => {
    let last: number | null = null;
    try {
      last = parseRememberedPreparationMinutes(window.localStorage.getItem(LAST_PREPARATION_MINUTES_KEY));
    } catch {
      last = null;
    }
    setRemembered(last);
    if (last != null && (PREPARATION_DURATION_PRESETS as readonly number[]).includes(last)) {
      setPrepMode("preset");
      setPrepDuration(last);
      setCustomDuration("");
    } else if (last != null) {
      setPrepMode("custom");
      setPrepDuration(last);
      setCustomDuration(String(last));
    } else {
      setPrepMode("preset");
      setPrepDuration(null);
      setCustomDuration("");
    }
    setConfirmCancel(false);
    setConfirmArchive(false);
  }, [order?.id]);

  if (!order)
    return (
      <aside ref={ref} className="grid content-start gap-5 rounded-2xl border border-line bg-paper p-5">
        <Empty text={text(C.select, lang)} />
      </aside>
    );

  const phone = buildOrderContact(order.customerPhone);
  const whatsapp = buildOrderWhatsAppUrl(order, lang);
  const next = NEXT[order.status];
  const customer = order.customerName || text(C.customerFallback, lang);
  const eta = getEtaState(order, now);
  const late = eta.kind === "late" || eta.kind === "due";
  const canExtend = !order.archivedAt && (order.status === "confirmed" || order.status === "preparing") && order.estimatedReadyAt != null;
  const archivable = canArchiveOrder(order);

  return (
    <aside
      ref={ref}
      aria-label={lang === "ar" ? `تفاصيل الطلب #${order.orderNumber}` : `Order #${order.orderNumber} details`}
      className="grid min-w-0 content-start gap-5 rounded-2xl border border-line bg-paper p-4 sm:p-5 lg:sticky lg:top-5 lg:h-fit"
    >
      <div className="grid gap-3 border-b border-line pb-4">
        <div className="flex min-w-0 items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs text-muted" dir="ltr">
              #{order.orderNumber}
            </p>
            <h2 className="mt-1 break-words text-2xl font-semibold" dir="auto">
              {customer}
            </h2>
            <p className="mt-1 text-sm text-muted" dir="auto">
              {order.branchName}
            </p>
          </div>
          <OrderStatusBadge status={order.status} lang={lang} />
        </div>
        <AgeEtaChips order={order} lang={lang} now={now} />
        <div className="grid grid-cols-2 gap-2 text-xs text-muted sm:grid-cols-3">
          <Info label={text(C.branch, lang)} value={order.branchName} />
          {order.tableLabel ? <Info label={text(C.table, lang)} value={order.tableLabel} /> : null}
          <Info label={text(C.source, lang)} value={source(order.source, lang)} />
          <Info label={text(C.created, lang)} value={date(order.createdAt, lang)} ltr />
        </div>
      </div>

      {order.archivedAt ? (
        <div role="status" className="grid gap-2 rounded-2xl border border-line bg-sand/30 p-4">
          <p className="inline-flex flex-wrap items-center gap-2 text-sm font-medium">
            <Archive className="size-4" />
            {text(C.archivedOn, lang)} <span dir="ltr">{date(order.archivedAt, lang)}</span>
          </p>
          <p className="text-xs leading-5 text-muted">{text(C.archiveHint, lang)}</p>
          <Button className="min-h-11 justify-start" disabled={busy} onClick={() => void onRestore(order)}>
            <ArchiveRestore className="size-4" />
            {pendingAction === "restore" ? text(C.sending, lang) : text(C.restore, lang)}
          </Button>
        </div>
      ) : null}

      <section className="grid gap-3" aria-labelledby="order-contact-title">
        <div className="flex items-center gap-2">
          <UserRound className="size-4 text-accent" />
          <h3 id="order-contact-title" className="font-semibold">
            {text(C.contact, lang)}
          </h3>
        </div>
        <div className="rounded-2xl border border-line bg-sand/20 p-4">
          <p className="font-medium" dir="auto">
            {customer}
          </p>
          {phone ? (
            <p className="mt-1 text-sm text-muted" dir="ltr">
              {order.customerPhone}
            </p>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2">
            {phone && whatsapp ? (
              <a
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-success px-4 text-sm font-medium text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                href={whatsapp}
                target="_blank"
                rel="noreferrer"
                aria-label={`${text(C.whatsapp, lang)} ${customer}`}
              >
                <ExternalLink className="size-4" />
                {text(C.whatsapp, lang)}
              </a>
            ) : null}
            {phone ? (
              <a
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line bg-paper px-4 text-sm font-medium text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                href={phone.tel}
                aria-label={`${text(C.call, lang)} ${customer}`}
              >
                <Phone className="size-4" />
                {text(C.call, lang)}
              </a>
            ) : null}
          </div>
          {!phone ? <p className="mt-2 text-sm text-muted">{text(C.noPhone, lang)}</p> : null}
        </div>
      </section>

      <section className="grid gap-3" aria-labelledby="order-status-title">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-muted">{lang === "ar" ? "الحالة الحالية" : "Current status"}</p>
            <h3 id="order-status-title" className="mt-1 flex items-center gap-2 font-semibold">
              <OrderStatusBadge status={order.status} lang={lang} />
            </h3>
          </div>
          {next ? <span className="text-xs text-muted">{text(C.next, lang)}</span> : null}
        </div>

        {eta.kind !== "none" ? (
          <div
            role="status"
            className={cn(
              "flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3 text-sm tabular-nums",
              late ? "border-bad/50 bg-bad/10 font-semibold text-bad" : "border-good/40 bg-good/10 font-medium text-good",
            )}
          >
            <span className="inline-flex items-center gap-2">
              <Timer className="size-4" />
              {formatEtaState(eta, lang)}
              {order.estimatedReadyAt ? <span dir="ltr">· {date(order.estimatedReadyAt,lang)}</span> : null}
            </span>
            {canExtend ? (
              <Button variant="outline" className="min-h-11" disabled={busy} onClick={() => void onExtend(order.id)}>
                {pendingAction === "extend" ? text(C.sending, lang) : text(C.extend, lang)}
              </Button>
            ) : null}
          </div>
        ) : canExtend ? (
          <Button variant="outline" className="min-h-11 justify-start" disabled={busy} onClick={() => void onExtend(order.id)}>
            {pendingAction === "extend" ? text(C.sending, lang) : text(C.extend, lang)}
          </Button>
        ) : null}

        {!order.archivedAt && order.status === "new" ? (
          <PreparationPicker
            lang={lang}
            mode={prepMode}
            duration={prepDuration}
            customDuration={customDuration}
            remembered={remembered}
            disabled={busy}
            onModeChange={setPrepMode}
            onDurationChange={setPrepDuration}
            onCustomChange={setCustomDuration}
          />
        ) : null}

        {order.archivedAt ? null : next ? (
          <Button
            className="min-h-12 w-full justify-between"
            disabled={busy || (order.status === "new" && prepDuration == null)}
            onClick={() => void onStatus(order.id, next, order.status === "new" ? prepDuration ?? undefined : undefined)}
          >
            {pendingAction === `status:${next}` ? text(C.sending, lang) : text(NEXT_LABEL[order.status], lang)}
            <ArrowRight className="size-4 rtl:rotate-180" />
          </Button>
        ) : (
          <div className="rounded-xl bg-sand/40 p-3 text-sm text-muted">
            {lang === "ar" ? "لا توجد خطوة تشغيلية تالية مسجلة للحالة الحالية." : "There is no next operational step recorded for this status."}
          </div>
        )}

        {feedback ? (
          <div
            role={feedback.kind === "error" ? "alert" : "status"}
            className={cn(
              "rounded-xl border p-3 text-sm",
              feedback.kind === "error" ? "border-bad/50 bg-bad/10 text-bad" : "border-good/40 bg-good/10 text-good",
            )}
          >
            {feedback.message}
          </div>
        ) : null}

        {/* No secondary status picker: only lawful transitions are next step + cancellation. */}
        {!order.archivedAt && order.status !== "cancelled" && order.status !== "completed" ? (
          <div className="pt-1">
            {confirmCancel ? (
              <div className="rounded-xl border border-danger/40 bg-danger/10 p-3">
                <div className="flex items-start gap-2">
                  <ShieldAlert className="mt-0.5 size-4 shrink-0 text-danger" />
                  <div>
                    <p className="font-medium">{text(C.confirmCancel, lang)}</p>
                    <p className="mt-1 text-xs leading-5 text-muted">{text(C.cancelBody, lang)}</p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="outline" disabled={busy} onClick={() => setConfirmCancel(false)}>
                    {text(C.keep, lang)}
                  </Button>
                  <Button
                    className="bg-danger text-accent-foreground hover:bg-danger/90"
                    disabled={busy}
                    onClick={() => {
                      setConfirmCancel(false);
                      void onStatus(order.id, "cancelled");
                    }}
                  >
                    {pendingAction === "status:cancelled" ? text(C.sending, lang) : text(C.confirm, lang)}
                  </Button>
                </div>
              </div>
            ) : (
              <Button variant="outline" className="min-h-11 text-danger" disabled={busy} onClick={() => setConfirmCancel(true)}>
                <XCircle className="size-4" />
                {text(C.cancel, lang)}
              </Button>
            )}
          </div>
        ) : null}
      </section>

      {archivable ? (
        <section className="grid gap-2 rounded-2xl border border-line bg-paper p-4" aria-label={text(C.archive, lang)}>
          {confirmArchive ? (
            <>
              <p className="text-sm font-medium">{text(C.confirmArchive, lang)}</p>
              <p className="text-xs leading-5 text-muted">{text(C.archiveHint, lang)}</p>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" className="min-h-11" disabled={busy} onClick={() => setConfirmArchive(false)}>
                  {text(C.keep, lang)}
                </Button>
                <Button className="min-h-11" disabled={busy} onClick={() => void onArchive(order)}>
                  <Archive className="size-4" />
                  {pendingAction === "archive" ? text(C.sending, lang) : text(C.confirm, lang)}
                </Button>
              </div>
            </>
          ) : (
            <>
              <Button variant="outline" className="min-h-11 justify-start" disabled={busy} onClick={() => setConfirmArchive(true)}>
                <Archive className="size-4" />
                {text(C.archive, lang)}
              </Button>
              <p className="text-xs leading-5 text-muted">{text(C.archiveHint, lang)}</p>
            </>
          )}
        </section>
      ) : null}

      <section className="grid gap-3" aria-labelledby="order-items-title">
        <div className="flex items-center justify-between gap-3">
          <h3 id="order-items-title" className="font-semibold">
            {text(C.items, lang)}
          </h3>
          <span className="text-xs text-muted">{formatItemCount(order.itemCount, lang)}</span>
        </div>
        <div className="grid gap-2">
          {order.items.map((item) => (
            <OrderItem key={item.id} item={item} lang={lang} currency={order.currency} />
          ))}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-2 rounded-2xl border border-line bg-sand/20 p-4 sm:grid-cols-2">
        <Info label={text(C.preparation, lang)} value={order.preparationDurationMinutes == null ? "—" : `${order.preparationDurationMinutes} ${text(C.minutes, lang)}`} ltr />
        <Info label={text(C.eta, lang)} value={order.estimatedReadyAt ? date(order.estimatedReadyAt,lang) : "—"} ltr />
      </section>
      <section className="grid gap-2 rounded-2xl border border-line bg-sand/20 p-4">
        <Info label={text(C.total, lang)} value={money(order.total, order.currency, lang)} strong ltr />
        {order.subtotal !== order.total ? <Info label={lang === "ar" ? "الإجمالي الفرعي" : "Subtotal"} value={money(order.subtotal, order.currency, lang)} ltr /> : null}
      </section>
      <div className="grid gap-2">
        <OrderReceiptButton staffOrderId={order.id} />
      </div>
      <section className="grid gap-2 rounded-2xl border border-line bg-paper p-4">
        <h3 className="font-semibold">{text(C.notes, lang)}</h3>
        <p className="text-sm leading-6 text-muted" dir="auto">
          {order.notes || text(C.noNotes, lang)}
        </p>
      </section>
      <Button variant="ghost" className="min-h-11 justify-start" onClick={() => void onBack()}>
        <ArrowLeft className="size-4 rtl:rotate-180" />
        {text(C.back, lang)}
      </Button>
    </aside>
  );
});

function PreparationPicker({
  lang,
  mode,
  duration,
  customDuration,
  remembered,
  disabled,
  onModeChange,
  onDurationChange,
  onCustomChange,
}: {
  lang: "ar" | "en";
  mode: "preset" | "custom";
  duration: number | null;
  customDuration: string;
  remembered: number | null;
  disabled: boolean;
  onModeChange: (mode: "preset" | "custom") => void;
  onDurationChange: (value: number | null) => void;
  onCustomChange: (value: string) => void;
}) {
  const customValid =
    /^\d+$/.test(customDuration) &&
    Number(customDuration) >= CUSTOM_PREPARATION_DURATION_MINUTES.min &&
    Number(customDuration) <= CUSTOM_PREPARATION_DURATION_MINUTES.max;
  const chooseCustom = () => {
    onModeChange("custom");
    onDurationChange(customValid ? Number(customDuration) : null);
  };
  return (
    <section className="grid gap-3 rounded-2xl border border-line bg-sand/20 p-4" aria-label={text(C.preparation, lang)}>
      <div>
        <p className="font-semibold">{text(C.preparation, lang)}</p>
        <p className="mt-1 text-xs text-muted">
          {remembered != null && duration === remembered ? text(C.rememberedPreparation, lang) : text(C.choosePreparation, lang)}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {PREPARATION_DURATION_PRESETS.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={mode === "preset" && duration === value}
            disabled={disabled}
            onClick={() => {
              onModeChange("preset");
              onDurationChange(value);
            }}
            className={cn(
              "min-h-11 rounded-xl border px-3 text-sm font-medium transition disabled:opacity-50",
              mode === "preset" && duration === value ? "border-ink bg-ink text-paper" : "border-line bg-paper hover:bg-sand/40",
            )}
          >
            {value} {text(C.minutes, lang)}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={mode === "custom"}
          disabled={disabled}
          onClick={chooseCustom}
          className={cn(
            "min-h-11 rounded-xl border px-3 text-sm font-medium transition disabled:opacity-50",
            mode === "custom" ? "border-ink bg-ink text-paper" : "border-line bg-paper hover:bg-sand/40",
          )}
        >
          {text(C.custom, lang)}
        </button>
      </div>
      {mode === "custom" ? (
        <div className="grid gap-2">
          <label htmlFor="custom-preparation-duration" className="text-xs font-medium text-muted">
            {text(C.custom, lang)}
          </label>
          <Input
            id="custom-preparation-duration"
            type="number"
            inputMode="numeric"
            min={CUSTOM_PREPARATION_DURATION_MINUTES.min}
            max={CUSTOM_PREPARATION_DURATION_MINUTES.max}
            step={1}
            value={customDuration}
            disabled={disabled}
            onChange={(event) => {
              const value = event.target.value;
              onCustomChange(value);
              onDurationChange(
                /^\d+$/.test(value) && Number(value) >= CUSTOM_PREPARATION_DURATION_MINUTES.min && Number(value) <= CUSTOM_PREPARATION_DURATION_MINUTES.max
                  ? Number(value)
                  : null,
              );
            }}
            aria-label={text(C.custom, lang)}
          />
          <p className={cn("text-xs text-muted", customDuration && !customValid && "text-danger")}>
            {customValid ? text(C.customHint, lang) : text(C.invalidPreparation, lang)}
          </p>
        </div>
      ) : null}
    </section>
  );
}

function Info({ label, value, strong = false, ltr = false }: { label: string; value: string; strong?: boolean; ltr?: boolean }) {
  return (
    <div className="min-w-0">
      <p className="text-[11px] text-muted">{label}</p>
      <p className={cn("mt-1 break-words text-sm", strong && "font-semibold")} dir={ltr ? "ltr" : "auto"}>
        {value}
      </p>
    </div>
  );
}
function OrderItem({ item, lang, currency }: { item: AdminOrder["items"][number]; lang: "ar" | "en"; currency: string }) {
  const name = lang === "ar" ? item.productNameAr || item.productNameEn : item.productNameEn || item.productNameAr;
  const selections = item.selectedOptions.filter((o) => o.type !== "note");
  const notes = item.selectedOptions.filter((o) => o.type === "note");
  return (
    <div className="grid min-w-0 gap-2 rounded-xl border border-line bg-sand/30 px-3 py-3">
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3">
        <span className="rounded-lg bg-paper px-2 py-1 text-xs font-semibold tabular-nums" dir="ltr">
          ×{item.quantity}
        </span>
        <span className="min-w-0 break-words text-sm font-medium" dir="auto">
          {name || text(C.itemFallback, lang)}
        </span>
        <span className="whitespace-nowrap text-sm font-medium" dir="ltr">
          {money(item.lineTotal, currency, lang)}
        </span>
      </div>
      {selections.length ? (
        <p className="text-xs text-muted" dir="auto">
          {selections
            .map((o) => (lang === "ar" ? o.nameAr || o.nameEn : o.nameEn || o.nameAr))
            .filter(Boolean)
            .join(lang === "ar" ? "، " : ", ")}
        </p>
      ) : null}
      {notes.map((n) => (
        <p key={`${item.id}-${n.id}`} className="rounded-lg bg-paper/70 px-2 py-1 text-xs leading-5" dir="auto">
          <strong>{lang === "ar" ? "ملاحظة الصنف:" : "Item note:"}</strong> {lang === "ar" ? n.nameAr || n.nameEn : n.nameEn || n.nameAr}
        </p>
      ))}
    </div>
  );
}
