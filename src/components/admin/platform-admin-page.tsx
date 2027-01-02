import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Activity, Archive, BarChart3, BellRing, Building2, CheckCircle2, ExternalLink, LayoutDashboard, LifeBuoy, Mail, MessageCircle, PackageCheck, Clock3, Phone, Search, Settings, ShieldCheck, Store, Users, Wallet, Wrench, XCircle } from "lucide-react";
import { ErrorState, LoadingState, MetricRow, PageHeader, SectionHeader } from "@/components/internal-design-system";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { archivePlatformOrder, getPlatformActivationInbox, getPlatformCustomerNotifications, getPlatformDashboard, getActivationContactMarks, getPlatformOrders, setActivationContactMark, updatePlatformOrderStatus, updatePlatformTenantStatus, type PlatformActivationRow, type PlatformCustomerNotification, type PlatformDashboard, type PlatformOrder, type PlatformTenant } from "@/lib/menu/platform";
import { ACTIVATION_STAGE_LABELS, buildActivationMailtoUrl, buildActivationWhatsAppUrl, isIncompleteStage, type ActivationStage } from "@/lib/menu/activation-follow-up";
import { cn } from "@/lib/utils";
import type { OrderStatus } from "@/lib/menu/orders";
import { ADMIN_ROUTES, ADMIN_WORKSPACE_TABS, type Tab } from "@/lib/admin/routes";
import { ActivationFunnelPanel } from "@/components/admin/activation-funnel-panel";
import { MarketingFunnelPanel } from "@/components/admin/marketing-funnel-panel";
import { SupportInbox } from "@/components/admin/support-inbox";
import { getSupportAdminSummary } from "@/lib/menu/support";

const ORDER_LABELS: Record<OrderStatus, string> = { new: "جديد", confirmed: "مؤكد", preparing: "قيد التحضير", ready: "جاهز", completed: "مكتمل", cancelled: "ملغى" };
const emptyPlatform = (): PlatformDashboard => ({ tenants: [], branches: [], members: [], projects: [], activity: [], analytics: { visits: 0, productViews: 0, qrScans: 0, whatsappClicks: 0, orders: 0, completedOrders: 0 }, subscriptions: [], expiredTrialCount: 0, tenantCount: 0, activeTenantCount: 0, publishedTenantCount: 0, branchCount: 0, productCount: 0, orderCount: 0, openOrderCount: 0, menuEventCount: 0, activeSubscriptionCount: 0, trialSubscriptionCount: 0 });
function fmt(v: string) { try { const date = new Date(v); const day = new Intl.DateTimeFormat("ar-SA-u-nu-latn-ca-gregory", { dateStyle: "medium", timeZone: "Asia/Riyadh" }).format(date); const time = new Intl.DateTimeFormat("ar-SA-u-nu-latn", { timeStyle: "short", timeZone: "Asia/Riyadh" }).format(date); return `${day} · ${time}`; } catch { return v; } }
function phoneHref(value: string) { const digits = value.replace(/[^0-9+]/g, ""); return digits ? `tel:${digits}` : ""; }
function whatsappHref(value: string) { const digits = value.replace(/[^0-9]/g, ""); return digits ? `https://wa.me/${digits}` : ""; }
const NAV: Array<{ id: Tab; label: string; icon: typeof LayoutDashboard }> = [ { id: "overview", label: "الرئيسية", icon: LayoutDashboard }, { id: "activation", label: "متابعة التفعيل", icon: BellRing }, { id: "tenants", label: "المطاعم", icon: Store }, { id: "orders", label: "الطلبات", icon: PackageCheck }, { id: "clients", label: "العملاء والحسابات", icon: Users }, { id: "branches", label: "الفروع", icon: Building2 }, { id: "projects", label: "المشاريع", icon: Wrench }, { id: "subscriptions", label: "الاشتراكات", icon: Wallet }, { id: "analytics", label: "تحليلات المنصة", icon: BarChart3 }, { id: "activity", label: "سجل النشاط", icon: Activity }, { id: "support", label: "طلبات المساعدة", icon: LifeBuoy }, { id: "system", label: "النظام والأمان", icon: ShieldCheck } ];
const ADMIN_GROUPS: Array<{ id: string; label: string; items: Tab[] }> = [ { id: "overview", label: "نظرة عامة", items: ["overview"] }, { id: "customers", label: "العملاء", items: ["support", "activation", "tenants", "clients", "branches", "projects"] }, { id: "commerce", label: "التجارة والتشغيل", items: ["orders", "subscriptions"] }, { id: "intelligence", label: "الذكاء التشغيلي", items: ["analytics", "activity"] }, { id: "system", label: "النظام", items: ["system"] } ];
export function PlatformAdminPage({ initialTab = "overview" }: { initialTab?: Tab }) {
  const navigate = useNavigate(); const { user, isPending } = useCurrentUserState(); const [tab, setTab] = useState<Tab>(initialTab); const [platform, setPlatform] = useState<PlatformDashboard>(emptyPlatform); const [orders, setOrders] = useState<PlatformOrder[]>([]); const [orderStatus, setOrderStatus] = useState<OrderStatus | "all">("all"); const [orderQuery, setOrderQuery] = useState(""); const [selectedOrder, setSelectedOrder] = useState<PlatformOrder | null>(null); const [query, setQuery] = useState(""); const [loading, setLoading] = useState(true); const [hasLoaded, setHasLoaded] = useState(false); const [ordersLoading, setOrdersLoading] = useState(false); const [error, setError] = useState(""); const [saving, setSaving] = useState<string | null>(null); const [activationRows, setActivationRows] = useState<PlatformActivationRow[]>([]); const [activationLoading, setActivationLoading] = useState(false); const [activationStage, setActivationStage] = useState<ActivationStage | "incomplete" | "all">("incomplete"); const [customerNotificationsOpen, setCustomerNotificationsOpen] = useState(false); const [customerNotifications, setCustomerNotifications] = useState<PlatformCustomerNotification[]>([]); const [customerNotificationCount, setCustomerNotificationCount] = useState(0); const [customerAlert, setCustomerAlert] = useState<PlatformCustomerNotification | null>(null); const [supportBadge, setSupportBadge] = useState(0); const supportLatestRef = useRef<string | null>(null); const [supportAlert, setSupportAlert] = useState(false);
  const filteredTenants = useMemo(() => filterRows(platform.tenants, query, (t) => [t.nameAr, t.nameEn, t.slug, t.city, t.ownerName, t.ownerEmail]), [platform.tenants, query]); const filteredBranches = useMemo(() => filterRows(platform.branches, query, (b) => [b.tenantName, b.nameAr, b.nameEn, b.city, b.phone]), [platform.branches, query]); const filteredMembers = useMemo(() => filterRows(platform.members, query, (m) => [m.tenantName, m.name, m.email, m.role]), [platform.members, query]); const filteredProjects = useMemo(() => filterRows(platform.projects, query, (p) => [p.businessName, p.city, p.contactName, p.contactPhone, p.status]), [platform.projects, query]);
  const customerNotificationReadKey = "menu-v3:platform-admin:customer-notifications-read-at";
  const customerNotificationCursor = useRef<string | null>(null);

  async function pollCustomerNotifications(initial = false) {
    const cursor = new Date().toISOString();
    const storedReadAt = typeof window !== "undefined" ? window.localStorage.getItem(customerNotificationReadKey) : null;
    const since = customerNotificationCursor.current ?? (storedReadAt || cursor);
    try {
      const result = await getPlatformCustomerNotifications({ data: { since } });
      if (!result.ok) return;
      setCustomerNotifications(result.data.recent);
      const latestCreatedAt = result.data.recent.reduce((latest, item) => item.createdAt > latest ? item.createdAt : latest, cursor);
      customerNotificationCursor.current = latestCreatedAt > cursor ? latestCreatedAt : cursor;
      if (initial && !storedReadAt) {
        window.localStorage.setItem(customerNotificationReadKey, customerNotificationCursor.current);
        return;
      }
      if (!result.data.newCustomers.length) return;      setCustomerNotificationCount((count) => count + result.data.newCustomers.length);
      const latest = result.data.newCustomers[0];
      setCustomerAlert(latest);
      if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
        new Notification("عميل جديد في Menu V3", { body: latest.tenantName ? `تم تسجيل ${latest.customerName || latest.email || "عميل"} وإنشاء مساحة «${latest.tenantName}».` : "تم تسجيل عميل جديد في المنصة." });
      }
      window.setTimeout(() => setCustomerAlert((current) => current?.tenantId === latest.tenantId ? null : current), 6000);
    } catch {
      // Notifications are non-blocking; the main admin surface remains usable if polling fails.
    }
  }

  async function loadActivation() { setActivationLoading(true); try { const result = await getPlatformActivationInbox(); if (!result.ok) setError(result.error); else setActivationRows(result.data); } catch (e) { setError(e instanceof Error ? e.message : "تعذر تحميل صندوق متابعة التفعيل"); } finally { setActivationLoading(false); } }
  async function loadOrders() { setOrdersLoading(true); try { const result = await getPlatformOrders({ data: { status: orderStatus === "all" ? undefined : orderStatus, q: orderQuery.trim() || undefined } }); if (!result.ok) setError(result.error); else { setOrders(result.data); setSelectedOrder((current) => current && result.data.some((x) => x.id === current.id) ? result.data.find((x) => x.id === current.id) ?? current : result.data[0] ?? null); } } catch (e) { setError(e instanceof Error ? e.message : "تعذر تحميل الطلبات"); } finally { setOrdersLoading(false); } }
  async function load() { setLoading(true); setError(""); try { const p = await getPlatformDashboard(); if (!p.ok) setError(p.error); else { setPlatform(p.data); setHasLoaded(true); } } catch (e) { setError(e instanceof Error ? e.message : "تعذر تحميل مركز تحكم المنصة"); } finally { setLoading(false); } }
  function selectTab(next: Tab) {
    setTab(next);
    setQuery("");
    if (next === "overview") {
      void navigate({ to: "/admin" });
      return;
    }
    const workspace = Object.entries(ADMIN_WORKSPACE_TABS).find(([, tab]) => tab === next)?.[0];
    if (!workspace) return;
    void navigate({ to: "/admin/$workspace", params: { workspace } });
  }
  useEffect(() => { setTab(initialTab); }, [initialTab]);
  useEffect(() => { if (isPending) return; if (!user) { void navigate({ to: "/login", search: { redirect: "/admin" } as never, replace: true }); return; } void load(); void pollCustomerNotifications(true); }, [isPending, user]);
  useEffect(() => {
    if (isPending || !user) return;
    const timer = window.setInterval(() => void pollCustomerNotifications(), 10000);
    return () => window.clearInterval(timer);
  }, [isPending, user]);
  useEffect(() => {
    if (isPending || !user) return;
    let active = true;
    const pollSupport = async () => {
      try {
        const result = await getSupportAdminSummary();
        if (!active || !result.ok) return;
        setSupportBadge(result.data.unseen + result.data.unreadReplies);
        if (supportLatestRef.current && result.data.latestAt && result.data.latestAt > supportLatestRef.current) {
          setSupportAlert(true);
          if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
            new Notification("طلب مساعدة جديد في Menuun", { body: "عميل منحك صلاحية دخول مؤقتة. افتح صندوق طلبات المساعدة." });
          }
          window.setTimeout(() => setSupportAlert(false), 8000);
        }
        if (result.data.latestAt) supportLatestRef.current = result.data.latestAt;
      } catch { /* non-blocking */ }
    };
    void pollSupport();
    const timer = window.setInterval(() => void pollSupport(), 30_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [isPending, user]);
  useEffect(() => { if (isPending || !user || tab !== "activation") return; void loadActivation(); }, [tab, isPending, user]);
  useEffect(() => { if (isPending || !user || tab !== "orders") return; const timer = window.setTimeout(() => void loadOrders(), 180); return () => window.clearTimeout(timer); }, [tab, orderStatus, orderQuery, isPending, user]);
  async function toggle(t: PlatformTenant) { setSaving(t.id); const r = await updatePlatformTenantStatus({ data: { tenantId: t.id, isActive: !t.isActive } }); if (!r.ok) setError(r.error); else setPlatform((current) => ({ ...current, activeTenantCount: current.activeTenantCount + (r.data.isActive ? 1 : -1), tenants: current.tenants.map((x) => x.id === t.id ? { ...x, isActive: r.data.isActive } : x) })); setSaving(null); }
  async function changeOrderStatus(id: string, status: OrderStatus) { setSaving(id); const result = await updatePlatformOrderStatus({ data: { id, status } }); if (!result.ok) setError(result.error); else { setOrders((current) => current.map((order) => order.id === id ? result.data : order)); setSelectedOrder(result.data); setPlatform((current) => ({ ...current, openOrderCount: current.openOrderCount + (isOpenOrder(result.data.status) ? 1 : 0) - (selectedOrder && isOpenOrder(selectedOrder.status) ? 1 : 0) })); } setSaving(null); }
  async function archiveOrder(order: PlatformOrder) { if (!window.confirm(`إزالة الطلب #${order.orderNumber} من لوحة التشغيل؟\nسيتم أرشفته وليس حذف سجله التاريخي.`)) return; setSaving(order.id); const result = await archivePlatformOrder({ data: { id: order.id } }); if (!result.ok) setError(result.error); else { setOrders((current) => current.filter((x) => x.id !== order.id)); setSelectedOrder((current) => current?.id === order.id ? null : current); setPlatform((current) => ({ ...current, orderCount: Math.max(0, current.orderCount - 1), openOrderCount: isOpenOrder(order.status) ? Math.max(0, current.openOrderCount - 1) : current.openOrderCount })); } setSaving(null); }
  function toggleCustomerNotifications() {
    setCustomerNotificationsOpen((value) => !value);
    setCustomerNotificationCount(0);
    if (typeof window !== "undefined") window.localStorage.setItem(customerNotificationReadKey, new Date().toISOString());  }
  async function enableBrowserNotifications() {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    await Notification.requestPermission();
  }
  if (isPending || !user) return <div className="grid min-h-[60vh] place-items-center text-sm text-muted">جار التحقق من صلاحيات مالك المنصة...</div>;
  const activeNav = NAV.find((item) => item.id === tab);
  return <>
    {supportAlert ? <div role="status" aria-live="polite" className="fixed inset-x-4 top-4 z-[60] mx-auto max-w-md rounded-2xl border border-line bg-paper p-4 shadow-2xl">
      <p className="text-xs font-semibold text-accent">طلب مساعدة جديد</p>
      <p className="mt-1 font-semibold">عميل منحك صلاحية دخول مؤقتة</p>
      <Link to={"/admin/support" as never} onClick={() => setSupportAlert(false)} className="mt-3 inline-flex min-h-11 items-center rounded-lg bg-ink px-3 text-xs text-paper">فتح صندوق الدعم</Link>
    </div> : null}
    {customerAlert ? <div role="status" aria-live="polite" className="fixed inset-x-4 top-4 z-[60] mx-auto max-w-md rounded-2xl border border-line bg-paper p-4 shadow-2xl">
      <p className="text-xs font-semibold text-accent">عميل جديد</p>
      <p className="mt-1 font-semibold">{customerAlert.tenantName || "مساحة عمل جديدة"}</p>
      <p className="mt-1 text-sm text-muted">{customerAlert.customerName || customerAlert.email || "تم تسجيل عميل جديد."}</p>
      <Link to="/admin/users" onClick={() => setCustomerAlert(null)} className="mt-3 inline-flex min-h-11 items-center rounded-lg bg-ink px-3 text-xs text-paper">فتح الحسابات</Link>
    </div> : null}
    <main className="mx-auto grid max-w-[1500px] gap-5 px-4 py-4 sm:px-6 lg:px-8 lg:py-8">
      <PageHeader
        eyebrow="إدارة المنصة"
        title="مركز تحكم Menuun"
        description="مساحة تشغيل مستقلة لمالك المنصة لمراجعة المطاعم، الطلبات، الحسابات، الاشتراكات، الذكاء التشغيلي، والنظام."
        actions={<div className="flex flex-wrap gap-2">
          <Button variant="outline" aria-label="إشعارات العملاء الجدد" aria-expanded={customerNotificationsOpen} onClick={toggleCustomerNotifications}>
            <BellRing className="size-4" />
            إشعارات
            {customerNotificationCount > 0 ? <span className="rounded-full bg-bad px-2 py-0.5 text-[10px] text-white">{customerNotificationCount > 99 ? "99+" : customerNotificationCount}</span> : null}
          </Button>
          <Button variant="outline" onClick={() => { void load(); if (tab === "orders") void loadOrders(); }} disabled={loading || ordersLoading}>
            <span className={cn("size-4", (loading || ordersLoading) && "animate-spin")}>↻</span>
            تحديث البيانات
          </Button>
        </div>}
      />
      {customerNotificationsOpen ? <CustomerNotificationPanel notifications={customerNotifications} onClose={() => setCustomerNotificationsOpen(false)} onOpenAccounts={() => setCustomerNotificationsOpen(false)} onEnableBrowserNotifications={() => void enableBrowserNotifications()} /> : null}
      <div className="grid gap-5 lg:grid-cols-[250px_minmax(0,1fr)]">
        <AdminNavigation tab={tab} platform={platform} supportBadge={supportBadge} onSelect={selectTab} />
        <section className="min-w-0 grid gap-4">
          {error ? <ErrorState title={hasLoaded ? "تعذر تحميل بعض بيانات المنصة" : "تعذر تحميل لوحة المنصة"} message={hasLoaded ? error : "لم نعرض أرقاماً صفرية أو جداول فارغة لأن بيانات المنصة غير مؤكدة من الخادم الآن."} action={<Button variant="outline" className="min-h-11" onClick={() => { void load(); if (tab === "orders") void loadOrders(); }}>إعادة المحاولة</Button>} /> : null}
          {tab === "support" ? <SupportInbox /> : null}
          {loading && !hasLoaded && tab !== "support" ? <LoadingState label="جارٍ تحميل مساحة إدارة المنصة…" /> : null}
          {hasLoaded ? <>
            <section className="rounded-2xl border border-line bg-paper p-4">
              <SectionHeader title="لقطة تشغيلية" description="أرقام حقيقية من بيانات المنصة الحالية فقط." />              <div className="mt-2 grid gap-x-6 md:grid-cols-2 xl:grid-cols-4">
                <MetricRow label="المطاعم" value={platform.tenantCount.toLocaleString("ar-SA-u-nu-latn")} />
                <MetricRow label="النشطة" value={platform.activeTenantCount.toLocaleString("ar-SA-u-nu-latn")} />
                <MetricRow label="المنشورة" value={platform.publishedTenantCount.toLocaleString("ar-SA-u-nu-latn")} />
                <MetricRow label="الفروع" value={platform.branchCount.toLocaleString("ar-SA-u-nu-latn")} />
                <MetricRow label="الأصناف" value={platform.productCount.toLocaleString("ar-SA-u-nu-latn")} />
                <MetricRow label="الطلبات" value={platform.orderCount.toLocaleString("ar-SA-u-nu-latn")} />
                <MetricRow label="الطلبات المفتوحة" value={platform.openOrderCount.toLocaleString("ar-SA-u-nu-latn")} />
                <MetricRow label="الحسابات" value={platform.members.length.toLocaleString("ar-SA-u-nu-latn")} />
              </div>
            </section>
            {tab === "activation" || tab === "tenants" || tab === "clients" || tab === "branches" || tab === "projects" ? <Toolbar value={query} onChange={setQuery} placeholder={`ابحث في ${activeNav?.label ?? "المحتوى"}`} /> : null}
            {tab === "overview" ? <Overview platform={platform} onTab={selectTab} /> : null}
            {tab === "activation" ? <ActivationInbox rows={activationRows} loading={activationLoading} stage={activationStage} setStage={setActivationStage} query={query} /> : null}
            {tab === "tenants" ? <Tenants rows={filteredTenants} saving={saving} onToggle={toggle} /> : null}
            {tab === "orders" ? <Orders rows={orders} selected={selectedOrder} loading={ordersLoading} status={orderStatus} query={orderQuery} setStatus={setOrderStatus} setQuery={setOrderQuery} saving={saving} onStatus={changeOrderStatus} onArchive={archiveOrder} onSelect={setSelectedOrder} /> : null}
            {tab === "clients" ? <Clients rows={filteredMembers} /> : null}
            {tab === "branches" ? <Branches rows={filteredBranches} /> : null}
            {tab === "projects" ? <Projects rows={filteredProjects} /> : null}
            {tab === "subscriptions" ? <Subscriptions platform={platform} /> : null}
            {tab === "analytics" ? <Analytics platform={platform} /> : null}
            {tab === "activity" ? <ActivityView rows={platform.activity} /> : null}
            {tab === "system" ? <SystemView platform={platform} /> : null}
          </> : null}
        </section>
      </div>
    </main>
  </>;
}

function CustomerNotificationPanel({ notifications, onClose, onOpenAccounts, onEnableBrowserNotifications }: { notifications: PlatformCustomerNotification[]; onClose: () => void; onOpenAccounts: () => void; onEnableBrowserNotifications: () => void }) {
  const browserNotificationsAvailable = typeof window !== "undefined" && "Notification" in window;
  const browserNotificationsGranted = browserNotificationsAvailable && Notification.permission === "granted";
  return <aside className="rounded-2xl border border-line bg-paper p-4 shadow-sm" aria-label="إشعارات العملاء الجدد">
    <div className="flex items-start justify-between gap-3">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[.16em] text-accent">إشعارات العملاء</p>
        <h2 className="mt-1 font-semibold">آخر العملاء المسجلين</h2>
      </div>
      <button type="button" aria-label="إغلاق" onClick={onClose} className="rounded-lg px-2 py-1 text-sm hover:bg-sand">×</button>
    </div>    <div className="mt-3 grid max-h-80 gap-2 overflow-auto">
      {notifications.length ? notifications.map((customer) => <Link key={customer.tenantId} to="/admin/users" onClick={onOpenAccounts} className="rounded-xl border border-line bg-sand/30 p-3 text-start hover:bg-sand">
        <p className="text-sm font-semibold">{customer.tenantName || "مساحة عمل جديدة"}</p>
        <p className="mt-1 text-xs text-muted">{customer.customerName || customer.email || "عميل جديد"}</p>
        <p className="mt-1 text-[11px] text-muted">{fmt(customer.createdAt)}</p>
      </Link>) : <p className="rounded-xl border border-dashed border-line p-4 text-center text-xs text-muted">لا توجد إشعارات عملاء حتى الآن.</p>}
    </div>
    <div className="mt-3 grid gap-2">
      <Link to="/admin/users" onClick={onOpenAccounts} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-ink px-4 text-sm text-paper">فتح إدارة الحسابات</Link>
      {!browserNotificationsGranted ? <Button variant="outline" disabled={!browserNotificationsAvailable} onClick={onEnableBrowserNotifications}>تفعيل إشعارات الجهاز</Button> : null}
    </div>
  </aside>;
}

function AdminNavigation({ tab, platform, supportBadge = 0, onSelect }: { tab: Tab; platform: PlatformDashboard; supportBadge?: number; onSelect: (tab: Tab) => void }) { return <aside className="h-fit min-w-0 rounded-2xl border border-line bg-paper p-2 lg:sticky lg:top-4" aria-label="تنقل إدارة المنصة"><div className="px-3 py-3"><p className="text-xs font-semibold text-muted">إدارة المنصة</p><p className="mt-1 text-xs leading-5 text-muted">مساحات تشغيل المنصة الحالية</p></div><nav className="flex gap-2 overflow-x-auto pb-1 lg:grid lg:overflow-visible lg:pb-0">{ADMIN_GROUPS.map((group) => <section key={group.id} className="shrink-0 rounded-xl border border-line/70 bg-sand/20 p-1.5 lg:shrink" aria-labelledby={`admin-group-${group.id}`}><h2 id={`admin-group-${group.id}`} className="px-2.5 py-2 text-[11px] font-semibold tracking-wide text-muted">{group.label}</h2><div className="flex gap-1 lg:grid">{group.items.map((id) => { const item = NAV.find((candidate) => candidate.id === id); if (!item) return null; const Icon = item.icon; const badge = id === "orders" && platform.openOrderCount > 0 ? platform.openOrderCount : id === "support" && supportBadge > 0 ? supportBadge : null; return <a key={item.id} href={ADMIN_ROUTES[item.id]} role="button" aria-current={tab === item.id ? "page" : undefined} className={cn("flex min-h-11 w-auto shrink-0 items-center gap-3 whitespace-nowrap rounded-lg px-3 text-sm text-start transition-colors lg:w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", tab === item.id ? "bg-ink text-paper" : "text-ink-soft hover:bg-sand/60 hover:text-ink")}><Icon className="size-4 shrink-0" aria-hidden /><span className="min-w-0 flex-1 truncate">{item.label}</span>{badge ? <span className={cn("rounded-full px-2 py-0.5 text-[11px]", tab === item.id ? "bg-paper text-ink" : "bg-sand text-ink")}>{badge}</span> : null}</a>; })}</div></section>)}</nav><p className="px-3 py-3 text-[11px] leading-5 text-muted">إدارة الحسابات المتقدمة متاحة من مسار التحكم المخصص، مع بقاء الصلاحيات خادميًا.</p></aside>; }
function isOpenOrder(status: OrderStatus) { return status === "confirmed" || status === "preparing" || status === "ready"; } function filterRows<T>(rows: T[], q: string, fields: (row: T) => string[]) { const needle = q.trim().toLowerCase(); return needle ? rows.filter((row) => fields(row).some((value) => value.toLowerCase().includes(needle))) : rows; } function Toolbar({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) { return <label className="relative block rounded-2xl border border-line bg-paper p-3"><Search className="pointer-events-none absolute start-6 top-1/2 size-4 -translate-y-1/2 text-muted" /><Input className="ps-9" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} /></label>; } function Empty({ text }: { text: string }) { return <div className="rounded-2xl border border-dashed border-line p-10 text-center text-sm text-muted">{text}</div>; }
function Overview({ platform, onTab }: { platform: PlatformDashboard; onTab: (tab: Tab) => void }) { return <div className="grid gap-6"><section className="grid gap-3"><SectionHeader title="ملخص المطاعم والحسابات" description="المطاعم والحسابات والفروع التي تظهر فعليًا في بيانات المنصة." /><div className="grid gap-3 md:grid-cols-3"><Panel title="المطاعم" icon={<Store className="size-5" />} text={`${platform.tenantCount} مطعم · ${platform.activeTenantCount} نشط · ${platform.publishedTenantCount} منشور`} action="إدارة المطاعم" onClick={() => onTab("tenants")} /><Panel title="الحسابات والفريق" icon={<Users className="size-5" />} text={`${platform.members.length} عضوية مسجلة في البيانات الحالية`} action="عرض الحسابات والتحكم" onClick={() => onTab("clients")} /><Panel title="الفروع" icon={<Building2 className="size-5" />} text={`${platform.branchCount} فرع مرتبط بالمطاعم`} action="إدارة الفروع" onClick={() => onTab("branches")} /></div></section><section className="grid gap-3"><SectionHeader title="التجارة والتشغيل" description="عمليات حقيقية متاحة من مركز المنصة." /><div className="grid gap-3 md:grid-cols-2"><Panel title="الطلبات" icon={<PackageCheck className="size-5" />} text={`${platform.openOrderCount} مفتوح الآن · ${platform.orderCount} طلبًا غير مؤرشف`} action="فتح الطلبات" onClick={() => onTab("orders")} /><Panel title="الاشتراكات" icon={<Wallet className="size-5" />} text={`${platform.activeSubscriptionCount} نشطة · ${platform.trialSubscriptionCount} تجريبية`} action="عرض الاشتراكات" onClick={() => onTab("subscriptions")} /></div></section><section className="grid gap-3"><SectionHeader title="الذكاء التشغيلي" description="تحليلات وسجل نشاط مشتقان من البيانات الحالية، دون توقعات أو درجات مخترعة." /><div className="grid gap-3 md:grid-cols-2"><Panel title="تحليلات المنصة" icon={<BarChart3 className="size-5" />} text={`${platform.analytics.visits} زيارة · ${platform.analytics.productViews} مشاهدة صنف · ${platform.analytics.qrScans} مسح QR`} action="فتح التحليلات" onClick={() => onTab("analytics")} /><Panel title="سجل النشاط" icon={<Activity className="size-5" />} text={`${platform.activity.length} حدثًا متاحًا للمراجعة`} action="فتح السجل" onClick={() => onTab("activity")} /></div></section></div>; }
function Panel({ title, text, action, icon, onClick }: { title: string; text: string; action: string; icon: React.ReactNode; onClick: () => void }) { return <article className="grid gap-4 rounded-2xl border border-line bg-paper p-5"><div className="flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-sand/60">{icon}</span><h2 className="font-semibold">{title}</h2></div><p className="min-h-12 text-sm leading-6 text-muted">{text}</p><Button variant="outline" onClick={onClick}>{action}</Button></article>; }
function Tenants({ rows, saving, onToggle }: { rows: PlatformTenant[]; saving: string | null; onToggle: (t: PlatformTenant) => Promise<void> }) { return <div className="overflow-x-auto rounded-2xl border border-line bg-paper"><table className="w-full min-w-[1050px] text-sm"><thead className="bg-sand/40 text-xs text-muted"><tr>{["المطعم","المالك","الموقع","الفروع","الأصناف","الطلبات","الأعضاء","الخطة","الحالة","إجراء"].map((x) => <th key={x} className="p-4 text-start">{x}</th>)}</tr></thead><tbody>{rows.map((t) => <tr key={t.id} className="border-t border-line"><td className="p-4"><b>{t.nameAr || t.nameEn}</b><div className="text-xs text-muted">/{t.slug}</div></td><td className="p-4"><div>{t.ownerName || "—"}</div><div className="text-xs text-muted">{t.ownerEmail || t.ownerUserId}</div></td><td className="p-4">{t.city || "—"} · {t.country}</td><td className="p-4">{t.branchCount}</td><td className="p-4">{t.productCount}</td><td className="p-4">{t.orderCount}</td><td className="p-4">{t.memberCount}</td><td className="p-4">{{ free: "مجاني", growth: "نمو", pro: "احترافي" }[t.planCode] ?? t.planCode}</td><td className="p-4">{t.isActive ? "نشط" : "موقوف"}{t.isPublished ? " · منشور" : " · مسودة"}</td><td className="p-4"><div className="flex gap-2"><button type="button" disabled={saving === t.id} onClick={() => void onToggle(t)} className="inline-flex min-h-11 items-center rounded-md border border-line px-3 py-2 text-xs">{saving === t.id ? "جارٍ..." : t.isActive ? "إيقاف" : "تفعيل"}</button>{t.isPublished ? <a href={`/m/${t.slug}`} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 rounded-md border border-line px-3 py-2 text-xs"><ExternalLink className="size-3" />المنيو</a> : null}</div></td></tr>)}{!rows.length ? <tr><td colSpan={10}><Empty text="لا توجد مطاعم مطابقة." /></td></tr> : null}</tbody></table></div>; }
function Orders({ rows, selected, loading, status, query, setStatus, setQuery, saving, onStatus, onArchive, onSelect }: { rows: PlatformOrder[]; selected: PlatformOrder | null; loading: boolean; status: OrderStatus | "all"; query: string; setStatus: (v: OrderStatus | "all") => void; setQuery: (v: string) => void; saving: string | null; onStatus: (id: string, status: OrderStatus) => Promise<void>; onArchive: (order: PlatformOrder) => Promise<void>; onSelect: (order: PlatformOrder) => void }) { return <div className="grid gap-4 rounded-3xl border border-line bg-sand/20 p-3 md:p-4 lg:grid-cols-[1.05fr_.95fr]"><div className="grid content-start gap-3"><div className="grid gap-2 md:grid-cols-[1fr_190px]"><label className="relative"><Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted" /><Input className="ps-9" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="اسم العميل أو الجوال أو المطعم أو رقم الطلب" /></label><select value={status} onChange={(e) => setStatus(e.target.value as OrderStatus | "all")} className="h-11 rounded-md border border-line bg-paper px-3 text-sm"><option value="all">كل الحالات</option>{Object.entries(ORDER_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></div>{loading && !rows.length ? <Empty text="جار تحميل الطلبات…" /> : !rows.length ? <Empty text="لا توجد طلبات مطابقة." /> : <div className="grid gap-2">{rows.map((order) => <article key={order.id} className={cn("grid gap-3 rounded-2xl border bg-paper p-4", selected?.id === order.id ? "border-ink bg-sand/40" : "border-line")}><button type="button" onClick={() => onSelect(order)} className="grid gap-2 text-start"><div className="flex items-start justify-between gap-3"><div><strong>#{order.orderNumber} · {order.customerName || "عميل"}</strong><p className="mt-1 text-xs text-muted">{order.restaurantName} · {order.branchName}</p></div><Badge status={order.status} /></div><div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted"><span>{order.itemCount} عناصر · {order.total.toFixed(2)} {order.currency}</span><span>{fmt(order.createdAt)}</span></div></button><div className="flex flex-wrap gap-2">{order.customerPhone ? <a href={phoneHref(order.customerPhone)} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line px-2.5 text-xs"><Phone className="size-3.5" />اتصال</a> : null}{order.customerPhone ? <a href={whatsappHref(order.customerPhone)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line px-2.5 text-xs"><MessageCircle className="size-3.5" />واتساب</a> : null}{order.customerEmail ? <a href={`mailto:${order.customerEmail}`} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line px-2.5 text-xs"><Mail className="size-4" />بريد</a> : null}</div></article>)}</div>}</div><OrderDetail order={selected} saving={saving} onStatus={onStatus} onArchive={onArchive} /></div>; }
function Badge({ status }: { status: OrderStatus }) { return <span className="rounded-full bg-sand px-2.5 py-1 text-xs">{ORDER_LABELS[status]}</span>; }
function OrderDetail({ order, saving, onStatus, onArchive }: { order: PlatformOrder | null; saving: string | null; onStatus: (id: string, status: OrderStatus) => Promise<void>; onArchive: (order: PlatformOrder) => Promise<void> }) { if (!order) return <Empty text="اختر طلبًا من القائمة لعرض التفاصيل وإدارة حالته." />; const currentSaving = saving === order.id; return <aside className="grid content-start gap-5 rounded-2xl border border-line bg-paper p-5 lg:sticky lg:top-5 lg:h-fit"><div className="flex items-start justify-between gap-3"><div><p className="text-xs text-muted">طلب #{order.orderNumber}</p><h2 className="mt-1 text-2xl font-semibold">{order.customerName || "عميل"}</h2><p className="mt-1 text-sm text-muted">{order.restaurantName} · {order.branchName}</p></div><Badge status={order.status} /></div><div className="flex flex-wrap gap-2">{order.customerPhone ? <a href={phoneHref(order.customerPhone)} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line px-3 text-sm"><Phone className="size-4" />اتصال</a> : null}{order.customerPhone ? <a href={whatsappHref(order.customerPhone)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line px-3 text-sm"><MessageCircle className="size-4" />واتساب</a> : null}{order.customerEmail ? <a href={`mailto:${order.customerEmail}`} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line px-3 text-sm"><Mail className="size-4" />البريد</a> : null}</div><div className="grid gap-2 text-sm"><p><span className="text-muted">الجوال:</span> {order.customerPhone || "—"}</p>{order.customerEmail ? <p className="break-all"><span className="text-muted">البريد:</span> {order.customerEmail}</p> : null}<p><span className="text-muted">المصدر:</span> {order.source}</p><p><span className="text-muted">الإجمالي:</span> {order.total.toFixed(2)} {order.currency}</p>{order.notes ? <p><span className="text-muted">ملاحظات الطلب:</span> {order.notes}</p> : null}</div><div className="grid gap-2">{order.items.map((item) => <div key={item.id} className="grid gap-1 rounded-xl bg-sand/40 px-3 py-2 text-sm"><div className="flex justify-between gap-3"><span>{item.quantity} × {item.productNameAr}</span><span>{item.lineTotal.toFixed(2)}</span></div>{item.selectedOptions.length ? <p className="text-xs text-muted">{item.selectedOptions.map((option) => option.type === "note" ? `ملاحظة: ${option.nameAr}` : option.nameAr).join("، ")}</p> : null}</div>)}</div><div className="grid grid-cols-2 gap-2">{(["new", "confirmed", "preparing", "ready", "completed", "cancelled"] as OrderStatus[]).map((next) => <Button key={next} variant={next === order.status ? "default" : "outline"} disabled={currentSaving || next === order.status} onClick={() => void onStatus(order.id, next)}>{next === "completed" ? <CheckCircle2 className="size-4" /> : next === "cancelled" ? <XCircle className="size-4" /> : next === "ready" ? <PackageCheck className="size-4" /> : next === "preparing" ? <Clock3 className="size-4" /> : null}{ORDER_LABELS[next]}</Button>)}</div><Button variant="outline" disabled={currentSaving} onClick={() => void onArchive(order)}><Archive className="size-4" />إزالة من لوحة التشغيل</Button><p className="text-xs leading-5 text-muted">الإزالة هنا أرشفة آمنة وليست حذفًا نهائيًا؛ يحافظ النظام على سجل الطلب وعناصره وتاريخ حالاته.</p></aside>; }
function Clients({ rows }: { rows: PlatformDashboard["members"] }) { return <div className="grid gap-4"><div className="flex flex-col gap-3 rounded-2xl border border-line bg-paper p-4 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="font-semibold">العملاء والحسابات</h2><p className="mt-1 text-sm text-muted">العملاء الجدد يدخلون مباشرة بعد التسجيل، وهنا تبدأ المراجعة والتحكم الإداري.</p></div><Link to="/admin/users" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-ink px-4 py-2 text-sm font-medium text-paper">فتح التحكم الكامل بالحسابات</Link></div><div className="overflow-x-auto rounded-2xl border border-line bg-paper"><table className="w-full min-w-[850px] text-sm"><thead className="bg-sand/40 text-xs text-muted"><tr>{["العميل/المطعم","الحساب","الدور","تاريخ الإضافة"].map((x) => <th key={x} className="p-4 text-start">{x}</th>)}</tr></thead><tbody>{rows.map((m) => <tr key={`${m.tenantId}-${m.userId}`} className="border-t border-line"><td className="p-4 font-medium">{m.tenantName}</td><td className="p-4"><div>{m.name || "بدون اسم"}</div><div className="text-xs text-muted">{m.email || m.userId}</div></td><td className="p-4">{{ owner: "مالك", admin: "مدير", member: "عضو", staff: "موظف" }[m.role] ?? m.role}</td><td className="p-4">{fmt(m.createdAt)}</td></tr>)}{!rows.length ? <tr><td colSpan={4}><Empty text="لا توجد حسابات." /></td></tr> : null}</tbody></table></div></div>; }
function Branches({ rows }: { rows: PlatformDashboard["branches"] }) { return <div className="grid gap-3">{rows.map((b) => <article key={b.id} className="rounded-2xl border border-line bg-paper p-4"><div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between"><div><b>{b.nameAr || b.nameEn}</b><p className="text-sm text-muted">{b.tenantName} · {b.city || "—"}</p></div><span className="rounded-full bg-sand px-3 py-1 text-xs">{b.isActive ? "نشط" : "موقوف"}</span></div><p className="mt-2 text-xs text-muted">{b.phone || "لا يوجد هاتف"}</p></article>)}{!rows.length ? <Empty text="لا توجد فروع." /> : null}</div>; }
function Projects({ rows }: { rows: PlatformDashboard["projects"] }) { return <div className="grid gap-3"><section className="rounded-2xl border border-line bg-paper p-4"><SectionHeader title="مشاريع المواقع" description="طلبات إعداد مواقع خارجية وردت عبر قنوات التسويق، وليست مطاعم المنصة نفسها. لا تظهر هنا إلا الطلبات المسجلة في هذا المسار." /></section>{rows.map((p) => <article key={p.id} className="rounded-2xl border border-line bg-paper p-4"><div className="flex flex-col gap-2 md:flex-row md:justify-between"><div><b>{p.businessName || "مشروع بدون اسم"}</b><p className="text-sm text-muted">{p.contactName || "—"} · {p.contactPhone || "—"} · {p.city || "—"}</p></div><Status text={p.status} /></div><p className="mt-2 text-xs text-muted">{fmt(p.createdAt)}</p></article>)}{!rows.length ? <Empty text="لا توجد طلبات مشاريع مواقع مسجلة حتى الآن." /> : null}</div>; }
function Status({ text }: { text: string }) { return <span className="rounded-full bg-sand px-3 py-1 text-xs">{text || "—"}</span>; }
const SUB_STATUS_LABELS: Record<string, string> = { active: "نشط", trialing: "تجريبي", trial_expired: "تجربة منتهية", past_due: "متأخر السداد", cancelled: "ملغى", suspended: "موقوف" };
function Subscriptions({ platform }: { platform: PlatformDashboard }) {
  const rows = platform.subscriptions;
  const monthlyRevenue = rows.filter((r) => r.derivedStatus === "active").reduce((sum, r) => sum + r.monthlyPriceSar, 0);
  const byStatus = rows.reduce<Record<string, number>>((acc, r) => { acc[r.derivedStatus] = (acc[r.derivedStatus] ?? 0) + 1; return acc; }, {});
  return <div className="grid gap-4">
    <div className="grid gap-4 md:grid-cols-3">
      <article className="rounded-2xl border border-line bg-paper p-5"><h2 className="font-semibold">نشطة</h2><strong className="mt-2 block text-2xl">{platform.activeSubscriptionCount.toLocaleString("ar-SA-u-nu-latn")}</strong><p className="mt-1 text-sm text-muted">إيراد شهري متوقع من النشطة: {monthlyRevenue.toLocaleString("ar-SA-u-nu-latn")} ر.س</p></article>
      <article className="rounded-2xl border border-line bg-paper p-5"><h2 className="font-semibold">تجريبية سارية</h2><strong className="mt-2 block text-2xl">{platform.trialSubscriptionCount.toLocaleString("ar-SA-u-nu-latn")}</strong><p className="mt-1 text-sm text-muted">تجارب منتهية لم تُحدّث حالتها: {platform.expiredTrialCount.toLocaleString("ar-SA-u-nu-latn")}</p></article>
      <article className="rounded-2xl border border-line bg-paper p-5"><h2 className="font-semibold">توزيع الخطط والحالات الفعلية</h2><div className="mt-3 grid gap-2">{Object.entries(byStatus).map(([status, count]) => <div key={status} className="flex justify-between rounded-xl border border-line px-3 py-2 text-sm"><span>{SUB_STATUS_LABELS[status] ?? status}</span><b>{count}</b></div>)}</div></article>
    </div>
    <div className="overflow-x-auto rounded-2xl border border-line bg-paper"><table className="w-full min-w-[900px] text-sm"><thead className="bg-sand/40 text-xs text-muted"><tr>{["المطعم","الباقة","الحالة الفعلية","نهاية التجربة/الفترة","السعر الشهري","الأصناف"].map((x) => <th key={x} className="p-4 text-start">{x}</th>)}</tr></thead><tbody>{rows.map((r) => { const overLimit = r.maxProducts > 0 && r.productCount > r.maxProducts; return <tr key={r.tenantId} className="border-t border-line"><td className="p-4 font-medium">{r.tenantName}</td><td className="p-4">{r.planNameAr}</td><td className="p-4"><span className={cn("rounded-full px-2.5 py-1 text-xs", r.derivedStatus === "trial_expired" ? "bg-bad/10 text-bad" : "bg-sand")}>{SUB_STATUS_LABELS[r.derivedStatus] ?? r.derivedStatus}</span></td><td className="p-4">{r.trialEndsAt ? fmt(r.trialEndsAt) : r.currentPeriodEnd ? fmt(r.currentPeriodEnd) : "—"}</td><td className="p-4">{r.monthlyPriceSar.toLocaleString("ar-SA-u-nu-latn")} ر.س</td><td className="p-4">{r.maxProducts ? `${r.productCount} من ${r.maxProducts}` : `${r.productCount} · بلا حد`}{overLimit ? <span className="ms-2 rounded-full bg-warn/15 px-2 py-0.5 text-[11px] font-medium">تجاوز الحد</span> : null}</td></tr>; })}{!rows.length ? <tr><td colSpan={6}><Empty text="لا توجد اشتراكات." /></td></tr> : null}</tbody></table></div>
    <p className="text-xs leading-5 text-muted">الحالة الفعلية مشتقة للعرض فقط: التجربة المنتهية تظهر منتهية حتى لو بقيت مخزنة تجريبية، وتجاوز حد الأصناف يُعلَّم دون حظر أي عميل.</p>
  </div>;
}
function Analytics({ platform }: { platform: PlatformDashboard }) { const a = platform.analytics; return <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3"><ActivationFunnelPanel /><MarketingFunnelPanel /><MetricRow label="زيارات المنيو" value={a.visits.toLocaleString("ar-SA-u-nu-latn")} /><MetricRow label="مشاهدات الأصناف" value={a.productViews.toLocaleString("ar-SA-u-nu-latn")} /><MetricRow label="مسح QR" value={a.qrScans.toLocaleString("ar-SA-u-nu-latn")} /><MetricRow label="نقرات واتساب" value={a.whatsappClicks.toLocaleString("ar-SA-u-nu-latn")} /><MetricRow label="كل الطلبات" value={a.orders.toLocaleString("ar-SA-u-nu-latn")} /><MetricRow label="الطلبات المكتملة" value={a.completedOrders.toLocaleString("ar-SA-u-nu-latn")} /></div>; }
function ActivityView({ rows }: { rows: PlatformDashboard["activity"] }) { return <div className="grid gap-2">{rows.map((e) => <article key={e.id} className="rounded-2xl border border-line bg-paper p-4"><div className="flex flex-col gap-1 md:flex-row md:items-center md:justify-between"><div><b>{e.tenantName}</b><p className="text-sm text-muted">طلب #{e.orderNumber} · {e.fromStatus ? ORDER_LABELS[e.fromStatus as OrderStatus] ?? e.fromStatus : "—"} ← {ORDER_LABELS[e.toStatus as OrderStatus] ?? e.toStatus}</p></div><span className="text-xs text-muted">{fmt(e.createdAt)}</span></div><p className="mt-2 text-xs text-muted">بواسطة: {e.actorName || (e.actorUserId ? "مستخدم المنصة" : "النظام")}</p></article>)}{!rows.length ? <Empty text="لا توجد أحداث نشاط بعد." /> : null}</div>; }
function SystemView({ platform }: { platform: PlatformDashboard }) { return <div className="grid gap-4 md:grid-cols-2"><article className="rounded-2xl border border-line bg-paper p-5"><div className="flex items-center gap-3"><ShieldCheck className="size-5" /><h2 className="font-semibold">حالة الأمان</h2></div><ul className="mt-4 grid gap-3 text-sm text-muted"><li>✓ صلاحية مركز المنصة تتحقق خادميًا.</li><li>✓ بيانات المطاعم معزولة لكل مطعم على حدة.</li><li>✓ الطلبات مرتبطة بالمطعم والفرع.</li><li>✓ سجل تغييرات حالات الطلبات محفوظ.</li></ul></article><article className="rounded-2xl border border-line bg-paper p-5"><div className="flex items-center gap-3"><Settings className="size-5" /><h2 className="font-semibold">مؤشرات التشغيل</h2></div><div className="mt-4 grid gap-2 text-sm"><Row label="أحداث المنيو" value={String(platform.menuEventCount)} /><Row label="المطاعم" value={String(platform.tenantCount)} /><Row label="الفروع" value={String(platform.branchCount)} /><Row label="الأصناف" value={String(platform.productCount)} /><Row label="الطلبات المفتوحة" value={String(platform.openOrderCount)} /></div></article></div>; }
const CONTACTED_KEY = "menuun-admin-activation-contacted";
function ageDays(iso: string) { const t = new Date(iso).getTime(); return Number.isFinite(t) ? Math.max(0, Math.floor((Date.now() - t) / 86400000)) : null; }
function ActivationInbox({ rows, loading, stage, setStage, query }: { rows: PlatformActivationRow[]; loading: boolean; stage: ActivationStage | "incomplete" | "all"; setStage: (v: ActivationStage | "incomplete" | "all") => void; query: string }) {
  const counts = rows.reduce<Record<string, number>>((acc, r) => { acc[r.stage] = (acc[r.stage] ?? 0) + 1; return acc; }, {});
  const [contacted, setContacted] = useState<Record<string, string>>(() => { try { return JSON.parse(window.localStorage.getItem(CONTACTED_KEY) ?? "{}") as Record<string, string>; } catch { return {}; } });
  const [serverMarks, setServerMarks] = useState<boolean | null>(null);
  useEffect(() => { let cancelled = false; getActivationContactMarks().then((result) => { if (cancelled) return; if (result.ok) { setServerMarks(true); setContacted(result.data); } else setServerMarks(false); }).catch(() => { if (!cancelled) setServerMarks(false); }); return () => { cancelled = true; }; }, []);
  const toggleContacted = (userId: string) => {
    const nextContacted = !contacted[userId];
    setContacted((current) => { const next = { ...current }; if (nextContacted) next[userId] = new Date().toISOString(); else delete next[userId]; try { window.localStorage.setItem(CONTACTED_KEY, JSON.stringify(next)); } catch { /* local fallback marker */ } return next; });
    if (serverMarks) void setActivationContactMark({ data: { userId, contacted: nextContacted } }).catch(() => undefined);
  };
  const incomplete = rows.filter((r) => isIncompleteStage(r.stage)).length;
  const visible = filterRows(rows.filter((r) => stage === "all" ? true : stage === "incomplete" ? isIncompleteStage(r.stage) : r.stage === stage), query, (r) => [r.restaurantName, r.ownerName, r.ownerEmail, r.ownerPhone, r.slug]);
  const filters: Array<{ id: ActivationStage | "incomplete" | "all"; label: string }> = [
    { id: "incomplete", label: `غير مكتمل (${incomplete})` },
    { id: "registered_no_workspace", label: `${ACTIVATION_STAGE_LABELS.registered_no_workspace} (${counts.registered_no_workspace ?? 0})` },
    { id: "workspace_no_products", label: `${ACTIVATION_STAGE_LABELS.workspace_no_products} (${counts.workspace_no_products ?? 0})` },
    { id: "products_unpublished", label: `${ACTIVATION_STAGE_LABELS.products_unpublished} (${counts.products_unpublished ?? 0})` },
    { id: "published", label: `${ACTIVATION_STAGE_LABELS.published} (${counts.published ?? 0})` },
    { id: "all", label: `الكل (${rows.length})` },
  ];
  return <div className="grid gap-4">
    <section className="rounded-2xl border border-line bg-paper p-4">
      <SectionHeader title="صندوق متابعة التفعيل" description={`كل حساب لم يصل إلى منيو منشور، مرتباً بالأقدم نشاطاً. الروابط تفتح رسالة جاهزة تخص مرحلة كل عميل؛ لا يُرسل شيء تلقائياً. ${serverMarks ? "علامة «تم التواصل» محفوظة خادمياً وتظهر على كل الأجهزة." : "علامة «تم التواصل» محفوظة في هذا المتصفح فقط حتى تُطبق هجرة الحفظ الخادمي."}`} />
      <div className="mt-3 flex flex-wrap gap-2">{filters.map((f) => <button key={f.id} type="button" aria-pressed={stage === f.id} onClick={() => setStage(f.id)} className={cn("min-h-11 rounded-full border px-3 text-xs", stage === f.id ? "border-ink bg-ink text-paper" : "border-line hover:bg-sand/60")}>{f.label}</button>)}</div>
    </section>
    {loading && !rows.length ? <LoadingState label="جارٍ تحميل صندوق متابعة التفعيل…" /> : !visible.length ? <Empty text={query.trim() ? "لا توجد حسابات مطابقة لبحثك في هذه المرحلة." : "لا توجد حسابات في هذه المرحلة."} /> : <div className="grid gap-2">{visible.map((r) => {
      const wa = buildActivationWhatsAppUrl({ phone: r.ownerPhone, stage: r.stage, ownerName: r.ownerName, restaurantName: r.restaurantName });
      const mail = buildActivationMailtoUrl({ email: r.ownerEmail, stage: r.stage, ownerName: r.ownerName, restaurantName: r.restaurantName });
      return <article key={r.userId} className="grid gap-3 rounded-2xl border border-line bg-paper p-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2"><b>{r.restaurantName || r.ownerName || "حساب بدون اسم"}</b><span className="rounded-full bg-sand px-2.5 py-1 text-[11px]">{ACTIVATION_STAGE_LABELS[r.stage]}</span>{(() => { const stale = ageDays(r.lastActivityAt); const age = ageDays(r.registeredAt); if (stale == null) return null; const tone = stale >= 14 ? "bg-bad/10 text-bad" : stale >= 7 ? "bg-warn/15 text-ink" : "bg-sand text-muted"; return <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-medium", tone)}>منذ {age ?? "—"} يوم · راكد {stale} يوم</span>; })()}{contacted[r.userId] ? <span className="rounded-full bg-good/10 px-2.5 py-1 text-[11px] font-medium text-good">تم التواصل</span> : null}{r.slug ? <span className="text-xs text-muted">/{r.slug}</span> : null}</div>
          <p className="mt-1 text-xs leading-5 text-muted">{r.ownerName || "—"} · <span dir="ltr">{r.ownerEmail || "—"}</span> · <span dir="ltr">{r.ownerPhone || "بلا جوال"}</span> · {r.productCount} صنف · {r.isPublished ? "منشور" : "غير منشور"}</p>
          <p className="mt-1 text-[11px] text-muted">سجّل {fmt(r.registeredAt)} · آخر نشاط معروف {fmt(r.lastActivityAt)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {wa ? <a href={wa} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-ink px-3 text-sm text-paper"><MessageCircle className="size-4" />واتساب</a> : <span className="inline-flex min-h-11 items-center rounded-xl border border-dashed border-line px-3 text-xs text-muted">لا جوال صالح</span>}
          {mail ? <a href={mail} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line px-3 text-sm"><Mail className="size-4" />إيميل</a> : null}<button type="button" aria-pressed={Boolean(contacted[r.userId])} onClick={() => toggleContacted(r.userId)} className="inline-flex min-h-11 items-center rounded-xl border border-line px-3 text-sm">{contacted[r.userId] ? "إلغاء علامة التواصل" : "تم التواصل معه"}</button>
        </div>
      </article>;
    })}</div>}
  </div>;
}
function Row({ label, value }: { label: string; value: string }) { return <div className="flex justify-between rounded-xl border border-line px-3 py-2"><span className="text-muted">{label}</span><b>{value}</b></div>; }