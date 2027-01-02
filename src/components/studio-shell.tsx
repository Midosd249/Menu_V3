import { useEffect, useRef, useState } from "react";
import { Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { BarChart3, BellRing, Building2, CreditCard, Eye, Image, QrCode, Settings, LayoutDashboard, LifeBuoy, Palette, Upload, UtensilsCrossed, SlidersHorizontal, ExternalLink, Ellipsis, Users, ShieldCheck, X, UsersRound } from "lucide-react";
import { UserButton } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { LangToggle } from "@/components/lang-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { MenuunLogo } from "@/components/menuun-logo";
import { useLang } from "@/lib/lang";
import { copy, t } from "@/lib/menu/i18n";
import { useStudio } from "@/lib/menu/studio";
import { canManageTeam, canWriteSettings, type Permission } from "@/lib/auth/permissions";
import { getOrderNotificationSummary, type OrderNotificationSummary } from "@/lib/menu/order-notifications";
import { createOrderSoundManager, type OrderSoundPatternId } from "@/lib/menu/order-sound";
import { OrderSoundPanel } from "@/components/studio/order-sound-panel";
import { PushNotificationsPanel } from "@/components/studio/push-notifications-panel";
import { subscribePush } from "@/lib/menu/push";
import { currentPushSubscription, serializeSubscription } from "@/lib/menu/push-client";
import { getMySubscription, type CommercialSnapshot } from "@/lib/menu/commercial";
import { buildWhatsAppShareUrl } from "@/lib/menu/ai-whatsapp";
import { SUPPORT_WHATSAPP_NUMBER } from "@/lib/menu/managed-setup";
import { cn } from "@/lib/utils";
import { Sheet } from "@/components/state-panel";
import { MenuImportPanel } from "@/components/studio/menu-import-panel";
import { MobileBottomNav, WorkspaceNavigation, type WorkspaceNavigationItem } from "@/components/internal-design-system";
import { StudioGlobalSearch } from "@/components/studio-global-search";
import { SupportRequestButton } from "@/components/studio/support-request-button";
import { getMySupportMessages, markMySupportMessagesRead, replySupportMessage, type SupportMessageView } from "@/lib/menu/support";
import type { StudioSearchEntry } from "@/lib/menu/studio-search";

type StudioNavItem = {
  to: string;
  hash?: string;
  icon: typeof LayoutDashboard;
  label: { ar: string; en: string };
  description?: { ar: string; en: string };
  keywords?: string;
  activePaths?: readonly string[];
  exact?: boolean;
  permission?: Permission;
};

type StudioNavSection = {
  label: { ar: string; en: string };
  items: readonly StudioNavItem[];
};

// Owner-language navigation (batches A+B+C, 2026-12-26): four daily
// destinations in the bottom bar / sidebar top, everything else grouped
// once under مطعمك / قائمتك / شكل منيوك / حسابك. Removing an entry here
// only removes the navigation door — every route keeps working.
const PRIMARY_NAV: readonly StudioNavItem[] = [
  { to: "/studio", icon: LayoutDashboard, label: { ar: "الرئيسية", en: "Home" }, exact: true },
  { to: "/studio/menu", icon: UtensilsCrossed, label: copy.nav.menu },
  { to: "/studio/orders", icon: BellRing, label: { ar: "الطلبات", en: "Orders" } },
  { to: "/studio/preview", icon: Eye, label: { ar: "المعاينة", en: "Preview" } },
];

const PERFORMANCE_PATHS = ["/studio/growth", "/studio/intelligence", "/studio/intelligence-actions", "/studio/analytics", "/studio/reports"] as const;

const MORE_SECTIONS: readonly StudioNavSection[] = [
  {
    label: { ar: "مطعمك", en: "Your restaurant" },
    items: [
      { to: "/studio/growth", icon: BarChart3, label: { ar: "الأداء والنصائح", en: "Performance & tips" }, description: { ar: "كيف ماشي منيوك، ووش الخطوة الجاية", en: "How your menu is doing and what to do next" }, keywords: "النمو الذكاء الإجراءات التحليلات التقارير growth intelligence analytics reports", activePaths: PERFORMANCE_PATHS },
      { to: "/studio/guests", icon: UsersRound, label: { ar: "العملاء والتقييمات", en: "Customers & reviews" }, description: { ar: "من طلب منك، ومن قيّمك", en: "Who ordered from you and who reviewed you" } },
    ],
  },
  {
    label: { ar: "قائمتك", en: "Your menu" },
    items: [
      { to: "/studio/options", icon: SlidersHorizontal, label: { ar: "الأحجام والإضافات", en: "Sizes & add-ons" }, description: { ar: "مثل الحجم، الحليب، مستوى السكر", en: "Like size, milk and sugar level" }, keywords: "الخيارات options" },
      { to: "/studio/import", icon: Upload, label: { ar: "استيراد قائمة جاهزة", en: "Import a ready menu" }, description: { ar: "من ملف أو قائمة موجودة", en: "From a file or an existing menu" } },
    ],
  },
  {
    label: { ar: "شكل منيوك", en: "Menu look" },
    items: [
      { to: "/studio/brand", icon: Image, label: { ar: "الشعار والروابط", en: "Logo & links" }, description: { ar: "الشعار، الغلاف، واتساب، التواصل", en: "Logo, cover, WhatsApp and contact links" }, keywords: "الهوية brand", permission: "settings.write" },
      { to: "/studio/design", icon: Palette, label: { ar: "تصميم المنيو", en: "Menu design" }, description: { ar: "اختر شكل المنيو عند الضيف", en: "Choose how guests see your menu" }, keywords: "المظهر الثيم theme appearance", permission: "settings.write" },
      { to: "/studio/qr", icon: QrCode, label: { ar: "رمز QR والمشاركة", en: "QR & sharing" }, description: { ar: "للطاولات والملصقات", en: "For tables and stickers" } },
    ],
  },
  {
    label: { ar: "حسابك", en: "Your account" },
    items: [
      { to: "/studio/settings", icon: Settings, label: copy.nav.settings, description: { ar: "الفروع والساعات، الفريق، الخطة والفوترة، النشر، أمان الحساب", en: "Branches & hours, team, plan & billing, publishing, account security" }, permission: "settings.write" },
    ],
  },
];

// Desktop has room, so حسابك opens directly instead of one hub row.
const DESKTOP_SECTIONS: readonly StudioNavSection[] = [
  ...MORE_SECTIONS.slice(0, 3),
  {
    label: { ar: "حسابك", en: "Your account" },
    items: [
      { to: "/studio/branches", icon: Building2, label: { ar: "الفروع وساعات العمل", en: "Branches & hours" }, permission: "settings.write" },
      { to: "/studio/team", icon: Users, label: { ar: "الفريق والصلاحيات", en: "Team & permissions" }, permission: "team.write" },
      { to: "/studio/billing", icon: CreditCard, label: { ar: "الخطة والفوترة", en: "Plan & billing" }, permission: "settings.write" },
      { to: "/studio/settings", icon: Settings, label: copy.nav.settings, permission: "settings.write" },
    ],
  },
];

const PLATFORM_OWNER_EMAIL = "midosd2.mm@gmail.com";

export function StudioShell() {
  const { lang } = useLang();
  const { snapshot } = useStudio();
  const { user } = useCurrentUserState();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const locationHash = useRouterState({ select: (s) => s.location.hash });
  const isNavActive = (item: StudioNavItem) => item.hash ? pathname === item.to && locationHash === `#${item.hash}` : item.exact ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`) || (item.activePaths?.some((path) => pathname === path || pathname.startsWith(`${path}/`)) ?? false);
  const tenant = snapshot.tenant;
  const role = snapshot.role;
  const [moreOpen, setMoreOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [menuImportOpen, setMenuImportOpen] = useState(false);
  const [notificationSummary, setNotificationSummary] = useState<OrderNotificationSummary>({ newCount: 0, newOrderIds: [], latestNewOrder: null });
  const [commercial, setCommercial] = useState<CommercialSnapshot | null>(null);
  const [supportMessages, setSupportMessages] = useState<SupportMessageView[]>([]);
  const [supportUnread, setSupportUnread] = useState(0);
  const [supportReply, setSupportReply] = useState("");
  const [supportReplyBusy, setSupportReplyBusy] = useState(false);
  const [supportReplyError, setSupportReplyError] = useState<string | null>(null);
  const [orderAlert, setOrderAlert] = useState<OrderNotificationSummary["latestNewOrder"]>(null);
  const orderSoundRef = useRef<ReturnType<typeof createOrderSoundManager> | null>(null);
  if (!orderSoundRef.current) orderSoundRef.current = createOrderSoundManager();
  const orderSound = orderSoundRef.current;
  const [orderSoundState, setOrderSoundState] = useState(() => orderSound.getState());
  const [orderSoundMessage, setOrderSoundMessage] = useState<string | null>(null);
  const initialNotificationLoad = useRef(true);
  // Every new-order id already seen this session: alerting compares against
  // the whole visible set, so an older order resurfacing as "latest" after
  // the newest is confirmed does not re-alert as if it just arrived.
  const seenNewOrderIds = useRef<Set<string>>(new Set());
  const notificationTenantId = useRef<string | null>(null);
  const pollInFlight = useRef(false);
  const newCountRef = useRef(0);
  const pushedOrderIds = useRef<Set<string>>(new Set());
  const isPlatformOwner = user?.primaryEmail?.toLowerCase() === PLATFORM_OWNER_EMAIL;
  const publicHref = `/m/${tenant.slug}${snapshot.branches[0] ? `/${snapshot.branches[0].slug}` : ""}`;
  const trialDaysRemaining = commercial?.status === "trialing" && commercial.trialEndsAt
    ? Math.max(1, Math.ceil((new Date(commercial.trialEndsAt).getTime() - Date.now()) / 86_400_000))
    : null;
  const paidPlanWhatsAppUrl = buildWhatsAppShareUrl(
    lang === "ar"
      ? "مرحباً، أريد الاستمرار على خطة مدفوعة في Menuun."
      : "Hello, I would like to continue on a paid plan in Menuun.",
  );

  const canView = (item: StudioNavItem) => {
    // Billing and team are always blocked in support mode.
    if ((role === "support_view" || role === "support_edit") && (item.to === "/studio/billing" || item.to === "/studio/team")) return false;
    if (!item.permission) return true;
    if (item.permission === "team.write") return canManageTeam(role);
    if (item.permission === "settings.write") return canWriteSettings(role);
    return false;
  };

  const visibleDesktopSections = DESKTOP_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter(canView),
  })).filter((section) => section.items.length > 0);
  const visibleMoreSections = MORE_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter(canView),
  })).filter((section) => section.items.length > 0);

  const searchEntries: StudioSearchEntry[] = (() => {
    const seen = new Set<string>();
    const pages: StudioSearchEntry[] = [];
    const addPage = (item: StudioNavItem, section?: StudioNavSection) => {
      const id = `page:${item.to}#${item.hash ?? ""}`;
      if (seen.has(id) || !canView(item)) return;
      seen.add(id);
      pages.push({
        id, kind: "page", titleAr: item.label.ar, titleEn: item.label.en,
        subtitleAr: section?.label.ar, subtitleEn: section?.label.en,
        to: item.to, hash: item.hash,
        keywords: `${item.to.replaceAll("/", " ").replaceAll("-", " ")} ${item.keywords ?? ""}`,
      });
    };
    PRIMARY_NAV.forEach((item) => addPage(item));
    DESKTOP_SECTIONS.forEach((section) => section.items.forEach((item) => addPage(item, section)));
    const categoryName = new Map(snapshot.categories.map((category) => [category.id, category]));
    const products: StudioSearchEntry[] = snapshot.products.map((product) => ({
      id: `product:${product.id}`, kind: "product",
      titleAr: product.nameAr, titleEn: product.nameEn,
      subtitleAr: categoryName.get(product.categoryId ?? "")?.nameAr,
      subtitleEn: categoryName.get(product.categoryId ?? "")?.nameEn,
      to: "/studio/menu", query: product.nameAr,
    }));
    const categories: StudioSearchEntry[] = snapshot.categories.map((category) => ({
      id: `category:${category.id}`, kind: "category",
      titleAr: category.nameAr, titleEn: category.nameEn,
      to: "/studio/menu", query: category.nameAr,
    }));
    return [...pages, ...products, ...categories];
  })();

  const workspaceItems: WorkspaceNavigationItem[] = PRIMARY_NAV.filter(canView).map((item) => ({
    id: item.to,
    label: t(item.label, lang),
    icon: <item.icon className="size-4" />,
    active: isNavActive(item),
    badge: item.to === "/studio/orders" ? notificationSummary.newCount : undefined,
  }));

  const mobileItems: WorkspaceNavigationItem[] = [
    ...PRIMARY_NAV.filter(canView).map((item) => ({
      id: item.to,
      label: t(item.label, lang),
      icon: <item.icon className="size-4" />,
      active: isNavActive(item),
      badge: item.to === "/studio/orders" ? notificationSummary.newCount : undefined,
    })),
    {
      id: "more",
      label: t(copy.nav.more, lang),
      icon: <Ellipsis className="size-4" />,
      active: moreOpen || !PRIMARY_NAV.some((item) => isNavActive(item)),
    },
  ];

  const navigateTo = (item: WorkspaceNavigationItem) => {
    if (item.id === "more") {
      setMoreOpen(true);
      return;
    }
    void navigate({ to: item.id as never });
  };

  useEffect(() => {
    if (!moreOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMoreOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [moreOpen]);

  const platformAdminLink = <Link to="/admin" className="inline-flex min-h-11 items-center gap-2 text-sm text-ink-soft"><ShieldCheck className="size-4" />{lang === "ar" ? "إدارة المنصة" : "Platform Admin"}</Link>;
  // Always-available support: the same published WhatsApp number as the
  // marketing footer / managed-setup offer (single source in managed-setup.ts).
  const supportMessage = lang === "ar"
    ? `مرحباً Menuun، أحتاج مساعدة في Studio لمطعم ${tenant.nameAr}.`
    : `Hello Menuun, I need help in Studio for ${tenant.nameEn || tenant.nameAr}.`;
  const supportHref = `https://wa.me/${SUPPORT_WHATSAPP_NUMBER}?text=${encodeURIComponent(supportMessage)}`;
  const supportLink = (
    <a href={supportHref} target="_blank" rel="noopener noreferrer" data-studio-support-link className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-ink-soft hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-md">
      <LifeBuoy className="size-4 shrink-0" aria-hidden="true" />
      {lang === "ar" ? "الدعم عبر واتساب" : "WhatsApp support"}<ExternalLink className="size-3.5 shrink-0 text-muted" aria-hidden="true" />
    </a>
  );

  useEffect(() => {
    if (role === "support_view" || role === "support_edit") return;
    let active = true;
    const loadSupportMessages = async () => {
      try {
        const result = await getMySupportMessages();
        if (active && result.ok) {
          setSupportMessages(result.data.messages);
          setSupportUnread(result.data.unread);
        }
      } catch { /* non-blocking */ }
    };
    void loadSupportMessages();
    const timer = window.setInterval(() => void loadSupportMessages(), 30_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [role, tenant.id]);

  useEffect(() => {
    let active = true;
    const loadCommercial = async () => {
      try {
        const result = await getMySubscription();
        if (active) setCommercial(result);
      } catch {
        if (active) setCommercial(null);
      }
    };
    void loadCommercial();
    return () => { active = false; };
  }, [tenant.id]);

  const vibrateOrderAlert = () => {
    try { navigator.vibrate?.([200, 100, 200]); } catch { /* unsupported (e.g. iOS Safari) */ }
  };

  useEffect(() => {
    if (notificationTenantId.current !== tenant.id) {
      notificationTenantId.current = tenant.id;
      seenNewOrderIds.current = new Set();
      initialNotificationLoad.current = true;
    }
    let active = true;
    const poll = async () => {
      if (pollInFlight.current) return;
      pollInFlight.current = true;
      try {
        const result = await getOrderNotificationSummary({ data: { tenantId: tenant.id } });
        if (!active || !result.ok) return;
        const latest = result.data.latestNewOrder;
        const visibleIds = result.data.newOrderIds?.length
          ? result.data.newOrderIds
          : latest ? [latest.id] : [];
        const freshIds = initialNotificationLoad.current
          ? []
          : visibleIds.filter((id) => !seenNewOrderIds.current.has(id));
        visibleIds.forEach((id) => seenNewOrderIds.current.add(id));
        initialNotificationLoad.current = false;
        newCountRef.current = result.data.newCount;
        setNotificationSummary(result.data);
        if (freshIds.length && latest && !pushedOrderIds.current.has(latest.id)) {
          setOrderAlert(latest);
          vibrateOrderAlert();
          void orderSound.playForOrder(latest.id).then((played) => {
            if (!played && orderSound.getState().enabled && !orderSound.getState().muted) {
              setOrderSoundMessage(t(copy.orderSound.playbackFailed, lang));
            }
          });
          // Isolated: `new Notification()` throws on Android Chrome, and that
          // must never take the badge/summary update down with it.
          try {
            if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
              const title = lang === "ar" ? `طلب جديد #${latest.orderNumber}` : `New order #${latest.orderNumber}`;
              const body = `${latest.restaurantName}${latest.branchName ? ` · ${latest.branchName}` : ""} · ${latest.total.toFixed(2)} ${latest.currency}`;
              const registration = await navigator.serviceWorker?.getRegistration("/");
              if (registration) {
                await registration.showNotification(title, { body, tag: `menuun-order-${latest.id}`, data: { url: `/studio/orders?order=${encodeURIComponent(latest.id)}` } });
              } else {
                new Notification(title, { body });
              }
            }

          } catch { /* device notifications unavailable; in-page alert stands */ }
        }
      } catch {
        // Notifications are non-blocking; the orders page remains the source of truth.
      } finally {
        pollInFlight.current = false;
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 20_000);
    // Returning to the tab / regaining connectivity checks immediately
    // instead of waiting out the poll interval (background timers throttle).
    const onVisible = () => { if (document.visibilityState === "visible") void poll(); };
    const onFocus = () => void poll();
    const onOnline = () => void poll();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onOnline);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onOnline);
    };
  }, [lang, tenant.id]);

  // Stored intent from a previous session: re-unlock sound on the first
  // interaction anywhere in Studio (autoplay policy needs a gesture).
  useEffect(() => {
    if (orderSound.getState().enabled || !orderSound.hasStoredIntent()) return;
    let done = false;
    const unlock = () => {
      if (done) return;
      done = true;
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      void orderSound.unlock().then((ok) => {
        setOrderSoundState(orderSound.getState());
        if (ok && newCountRef.current > 0 && !orderSound.getState().muted) {
          vibrateOrderAlert();
          void orderSound.playAlert();
        }
      });
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Repeat sound + vibration while a new order stays unconfirmed; stops on
  // confirmation (count reaches 0) or mute.
  useEffect(() => {
    if (notificationSummary.newCount <= 0 || !orderSoundState.enabled || orderSoundState.muted) return;
    const timer = window.setInterval(() => {
      vibrateOrderAlert();
      void orderSound.playAlert();
    }, 20_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [notificationSummary.newCount, orderSoundState.enabled, orderSoundState.muted]);

  // Service-worker messages: (1) a push announced an order — remember it
  // so polling does not double-alert; (2) the push subscription rotated —
  // re-register the new endpoint for this tenant silently.
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; orderId?: string } | null;
      if (!data) return;
      if (data.type === "menuun:order-push" && data.orderId) {
        pushedOrderIds.current.add(data.orderId);
      }
      if (data.type === "menuun:push-subscription-changed") {
        void (async () => {
          const existing = await currentPushSubscription().catch(() => null);
          const serialized = existing ? serializeSubscription(existing) : null;
          if (serialized) {
            await subscribePush({
              data: { tenantId: tenant.id, ...serialized, platform: navigator.userAgent.slice(0, 200) },
            }).catch(() => undefined);
          }
        })();
      }
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [tenant.id]);

  // Tapping a tone (or "listen") previews it and is the enabling gesture.
  async function previewOrderSound(pattern?: OrderSoundPatternId) {
    setOrderSoundMessage(null);
    const wasEnabled = orderSound.getState().enabled;
    const success = await orderSound.preview(pattern);
    setOrderSoundState(orderSound.getState());
    setOrderSoundMessage(t(success ? (wasEnabled ? copy.orderSound.testSuccess : copy.orderSound.activated) : copy.orderSound.activationFailed, lang));
  }

  function changeOrderSoundVolume(volume: number) {
    setOrderSoundState(orderSound.setVolume(volume));
  }

  function muteOrderSound() {
    try { navigator.vibrate?.(0); } catch { /* unsupported */ }
    orderSound.mute();
    setOrderSoundState(orderSound.getState());
    setOrderSoundMessage(t(copy.orderSound.muted, lang));
  }

  function unmuteOrderSound() {
    orderSound.unmute();
    setOrderSoundState(orderSound.getState());
    if (newCountRef.current > 0) {
      vibrateOrderAlert();
      void orderSound.playAlert();
    }
    setOrderSoundMessage(t(copy.orderSound.unmuted, lang));
  }

  return <div data-platform-chrome className="min-h-dvh bg-paper lg:grid lg:grid-cols-[280px_1fr]">
    <aside data-studio-nav className="hidden border-e border-line bg-paper lg:flex lg:flex-col">
      <div className="grid gap-2 px-5 py-6"><Link to="/" aria-label="Menuun" data-studio-brand-logo className="inline-flex w-fit min-h-11 items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><MenuunLogo lang={lang} className="h-9 w-auto max-w-[9.5rem]" /></Link><p className="truncate text-sm text-muted">{lang === "ar" ? tenant.nameAr : tenant.nameEn || tenant.nameAr}</p></div>
      <WorkspaceNavigation
        items={workspaceItems}
        onSelect={navigateTo}
        ariaLabel={lang === "ar" ? "مساحات العمل" : "Workspaces"}
        footer={<div className="grid gap-3">{visibleDesktopSections.map((section) => <div key={section.label.en} className="grid gap-1"><p className="px-3 pb-1 text-[11px] font-bold uppercase tracking-[0.08em] text-ink-soft">{t(section.label, lang)}</p>{section.items.map((item) => { const active = isNavActive(item); const Icon = item.icon; return <Link key={item.to + (item.hash ?? "")} to={item.to as never} hash={item.hash} aria-current={active ? "page" : undefined} className={cn("flex min-h-11 items-center gap-2 rounded-md px-3 text-sm font-medium text-ink hover:bg-sand/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", active && "bg-sand font-semibold shadow-[inset_0_0_0_1px_var(--color-line)]")}><Icon className="size-4 shrink-0" />{t(item.label, lang)}</Link>; })}</div>)}</div>}
      />
      <div className="mt-auto grid gap-3 border-t border-line p-4">{supportLink}{isPlatformOwner ? platformAdminLink : null}{tenant.isPublished?<a href={publicHref} className="inline-flex min-h-11 items-center gap-2 text-sm text-ink-soft"><ExternalLink className="size-4" />{t(copy.studio.openMenu,lang)}</a>:null}<UserButton /></div>
    </aside>
    <div className="flex min-w-0 flex-col">
      {(role === "support_view" || role === "support_edit") ? <SupportRequestButton lang={lang} role={role} /> : null}
      <header className="relative flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 lg:px-8"><div className="flex min-w-0 items-center gap-3"><span data-studio-brand-logo className="inline-flex shrink-0 items-center rounded-lg lg:hidden"><MenuunLogo lang={lang} className="h-7 w-auto max-w-[7.5rem] lg:hidden" /></span><div className="min-w-0"><p className="truncate text-sm font-medium">{lang === "ar" ? tenant.nameAr : tenant.nameEn || tenant.nameAr}</p><p className="text-xs text-muted">{tenant.isPublished?t(copy.state.published,lang):t(copy.state.draft,lang)}</p></div></div><div className="flex w-full min-w-0 max-w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
        {pathname === "/studio/menu" ? <button type="button" onClick={() => setMenuImportOpen(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-paper px-3 text-sm font-medium text-ink-soft hover:bg-sand" aria-label={lang === "ar" ? "استيراد القائمة" : "Import menu"}><Upload className="size-4" />{lang === "ar" ? "استيراد" : "Import"}</button> : null}
        <StudioGlobalSearch entries={searchEntries} lang={lang} onNavigate={(entry) => { void navigate({ to: entry.to as never, hash: entry.hash, search: entry.query ? { q: entry.query } as never : undefined }); }} /><div className="relative"><button type="button" aria-label={lang === "ar" ? "نشاط وتنبيهات الطلبات" : "Order activity and notifications"} aria-expanded={notificationsOpen} onClick={() => { const next = !notificationsOpen; setNotificationsOpen(next); setOrderAlert(null); if (next && supportUnread > 0) { setSupportUnread(0); setSupportMessages((prev) => prev.map((m) => m.sender === "admin" && !m.readAt ? { ...m, readAt: new Date().toISOString() } : m)); void markMySupportMessagesRead().catch(() => undefined); } }} className={cn("relative grid size-11 place-items-center rounded-xl border border-line", notificationsOpen ? "bg-ink text-paper" : "bg-paper text-ink-soft hover:bg-sand")}><BellRing className="size-4" />{(notificationSummary.newCount + supportUnread) > 0 ? <span className="absolute -end-1 -top-1 grid min-w-5 place-items-center rounded-full bg-warn px-1 text-[10px] font-bold text-ink">{(notificationSummary.newCount + supportUnread) > 99 ? "99+" : notificationSummary.newCount + supportUnread}</span> : null}</button>{notificationsOpen ? <div className="fixed inset-x-3 top-16 z-50 max-h-[70dvh] w-auto overflow-auto rounded-2xl border border-line bg-paper p-4 shadow-2xl sm:absolute sm:start-0 sm:top-12 sm:max-h-[32rem] sm:w-[min(22rem,calc(100vw-2rem))]"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[.16em] text-accent">{lang === "ar" ? "نشاط الطلبات" : "Order activity"}</p><h2 className="mt-1 font-semibold">{notificationSummary.latestNewOrder?.restaurantName || (lang === "ar" ? "نشاطك" : "Your business")}</h2>{notificationSummary.latestNewOrder?.branchName ? <p className="mt-1 text-xs text-muted">{notificationSummary.latestNewOrder.branchName}</p> : null}<p className="mt-1 text-sm text-muted">{notificationSummary.newCount ? `${notificationSummary.newCount} ${lang === "ar" ? "طلب جديد" : "new orders"}` : (lang === "ar" ? "لا توجد طلبات جديدة" : "No new orders")}</p></div><button type="button" aria-label={lang === "ar" ? "إغلاق" : "Close"} onClick={() => setNotificationsOpen(false)} className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-sand"><X className="size-4" /></button></div>{notificationSummary.latestNewOrder ? <div className="mt-4 rounded-xl bg-sand/50 p-3"><div className="flex items-start justify-between gap-3"><div><p className="text-sm font-semibold">#{notificationSummary.latestNewOrder.orderNumber} · {notificationSummary.latestNewOrder.customerName || (lang === "ar" ? "عميل" : "Customer")}</p><p className="mt-1 text-xs text-muted">{notificationSummary.latestNewOrder.restaurantName} · {notificationSummary.latestNewOrder.branchName}</p><p className="mt-1 text-xs text-muted">{notificationSummary.latestNewOrder.total.toFixed(2)} {notificationSummary.latestNewOrder.currency} · {new Date(notificationSummary.latestNewOrder.createdAt).toLocaleString(lang === "ar" ? "ar-SA-u-nu-latn-ca-gregory" : "en-US", { dateStyle: "medium", timeStyle: "short" })}</p></div><span className="rounded-full bg-paper px-2 py-1 text-xs">{lang === "ar" ? "جديد" : "New"}</span></div></div> : null}<div className="mt-3 grid gap-2">
          <Link to="/studio/orders" onClick={() => setNotificationsOpen(false)} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-ink px-4 text-sm font-medium text-paper">{lang === "ar" ? "فتح الطلبات" : "Open orders"}</Link>
          <OrderSoundPanel lang={lang} state={orderSoundState} onPreview={(pattern) => void previewOrderSound(pattern)} onVolumeChange={changeOrderSoundVolume} onMute={muteOrderSound} onUnmute={unmuteOrderSound} />
          {orderSoundMessage ? <p role="status" aria-live="polite" className="text-xs text-muted">{orderSoundMessage}</p> : null}
          {supportMessages.length > 0 ? <div className="grid gap-2 rounded-xl border border-line p-3" data-support-messages>
            <p className="flex items-center gap-2 text-xs font-semibold text-ink"><LifeBuoy className="size-4 shrink-0 text-accent" aria-hidden />{lang === "ar" ? "رسائل فريق Menuun" : "Messages from the Menuun team"}</p>
            <ul className="grid max-h-56 gap-2 overflow-auto">
              {supportMessages.map((message) => <li key={message.id} className={cn("rounded-lg px-3 py-2 text-sm leading-6", message.sender === "admin" ? "bg-sand/60 text-ink" : "bg-ink text-paper ms-6")}>
                <p className="whitespace-pre-wrap break-words">{message.body}</p>
                <p className={cn("mt-1 text-[11px]", message.sender === "admin" ? "text-muted" : "text-paper/70")}>{message.sender === "admin" ? (lang === "ar" ? "فريق Menuun" : "Menuun team") : (lang === "ar" ? "أنت" : "You")} · {new Date(message.createdAt).toLocaleString(lang === "ar" ? "ar-SA-u-nu-latn-ca-gregory" : "en-US", { dateStyle: "medium", timeStyle: "short" })}</p>
              </li>)}
            </ul>
            <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); const body = supportReply.trim(); if (!body || supportReplyBusy) return; setSupportReplyBusy(true); setSupportReplyError(null); void replySupportMessage({ data: { body } }).then((result) => { if (result.ok) { setSupportMessages((prev) => [...prev, result.data]); setSupportReply(""); } else setSupportReplyError(result.error); }).catch(() => setSupportReplyError(lang === "ar" ? "تعذر إرسال الرد" : "Could not send reply")).finally(() => setSupportReplyBusy(false)); }}>
              <input value={supportReply} onChange={(event) => setSupportReply(event.target.value)} maxLength={1000} placeholder={lang === "ar" ? "رد قصير على فريق Menuun…" : "Short reply to the Menuun team…"} aria-label={lang === "ar" ? "رد على فريق Menuun" : "Reply to the Menuun team"} className="min-h-11 min-w-0 flex-1 rounded-lg border border-line bg-paper px-3 text-sm text-ink placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
              <button type="submit" disabled={supportReplyBusy || !supportReply.trim()} className="min-h-11 shrink-0 rounded-lg bg-ink px-4 text-sm font-medium text-paper disabled:opacity-50">{lang === "ar" ? "إرسال" : "Send"}</button>
            </form>
            {supportReplyError ? <p role="alert" className="text-xs text-bad">{supportReplyError}</p> : null}
          </div> : null}
          <PushNotificationsPanel tenantId={tenant.id} lang={lang} />
        </div></div> : null}</div><div className="flex items-center gap-2"><ThemeToggle /><LangToggle /></div><div className="lg:hidden"><UserButton /></div></div></header>
      {trialDaysRemaining !== null ? <div className="px-4 pt-4 lg:px-8">
        <div role="status" className="rounded-2xl border border-accent/30 bg-accent/5 px-4 py-3 text-sm text-ink">
          <p className="font-semibold">{lang === "ar" ? "أنت الآن في التجربة المجانية" : "You are on your free trial"}</p>
          <p className="mt-1 text-muted">{lang === "ar" ? "لديك " + trialDaysRemaining + " يوم متبقٍ للوصول الكامل إلى مزايا Pro." : trialDaysRemaining + " day" + (trialDaysRemaining === 1 ? "" : "s") + " remaining with full Pro access."}</p>
        </div>
      </div> : null}
      {commercial?.trialExpired ? <div className="px-4 pt-4 lg:px-8">
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-sand/50 px-4 py-3 text-sm text-ink">
          <div>
            <p className="font-semibold">{lang === "ar" ? "انتهت التجربة المجانية" : "Your free trial has ended"}</p>
            <p className="mt-1 text-muted">{lang === "ar" ? "تمت إعادتك تلقائياً إلى حدود الخطة المجانية. تواصل معنا للاستمرار على خطة مدفوعة." : "You are now on Free-plan limits. Contact us to continue on a paid plan."}</p>
          </div>
          <a href={paidPlanWhatsAppUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center rounded-xl bg-ink px-4 text-sm font-medium text-paper">{lang === "ar" ? "تواصل معنا عبر واتساب" : "Contact us on WhatsApp"}</a>
        </div>
      </div> : null}
      <div className="flex-1 px-4 py-6 pb-28 lg:px-8"><Outlet /></div>
      {pathname === "/studio" && role !== "support_view" && role !== "support_edit" ? <SupportRequestButton lang={lang} role={role} /> : null}
      <MobileBottomNav items={mobileItems} onSelect={navigateTo} />
    </div>
    {orderAlert ? <div className="fixed inset-x-4 top-16 z-[60] mx-auto max-w-md rounded-2xl border border-line bg-paper p-4 shadow-2xl lg:inset-x-auto lg:end-6"><div className="flex items-start gap-3"><div className="grid size-10 shrink-0 place-items-center rounded-xl bg-ink text-paper"><BellRing className="size-5" /></div><div className="min-w-0 flex-1"><p className="text-xs font-semibold uppercase tracking-[.16em] text-accent">{lang === "ar" ? "طلب جديد" : "New order"}</p><p className="mt-1 font-semibold">#{orderAlert.orderNumber} · {orderAlert.customerName || (lang === "ar" ? "عميل" : "Customer")}</p><p className="mt-1 text-xs text-muted">{orderAlert.restaurantName} · {orderAlert.branchName}</p><p className="mt-1 text-sm text-muted">{orderAlert.total.toFixed(2)} {orderAlert.currency}</p><Link to="/studio/orders" onClick={() => setOrderAlert(null)} className="mt-3 inline-flex min-h-11 items-center rounded-lg bg-ink px-3 text-xs font-medium text-paper">{lang === "ar" ? "مراجعة الطلب" : "Review order"}</Link></div><button type="button" aria-label={lang === "ar" ? "إغلاق" : "Close"} onClick={() => setOrderAlert(null)} className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-sand"><X className="size-4" /></button></div></div> : null}
    {menuImportOpen ? <Sheet title={lang === "ar" ? "استيراد القائمة" : "Import menu"} onClose={() => setMenuImportOpen(false)}><MenuImportPanel onClose={() => setMenuImportOpen(false)} /></Sheet> : null}
    {moreOpen?<div className="fixed inset-0 z-40 lg:hidden"><button type="button" className="absolute inset-0 bg-ink/40" aria-label={t(copy.studio.cancel,lang)} onClick={()=>setMoreOpen(false)} /><div className="absolute inset-x-0 bottom-0 max-h-[88dvh] overflow-auto rounded-t-2xl bg-paper p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"><div className="mb-3 flex items-center justify-between gap-3"><p className="text-sm font-semibold">{t(copy.nav.more,lang)}</p><button type="button" aria-label={lang === "ar" ? "إغلاق" : "Close"} onClick={()=>setMoreOpen(false)} className="grid size-11 place-items-center rounded-lg hover:bg-sand"><X className="size-4" /></button></div><div className="grid gap-4"><div className="rounded-lg border border-line p-3">{supportLink}</div>{isPlatformOwner? <div className="rounded-lg border border-line p-3">{platformAdminLink}</div>:null}{visibleMoreSections.map((section)=><div key={section.label.en} className="grid gap-1"><p className="px-1 pb-1 text-xs font-bold text-ink-soft">{t(section.label,lang)}</p>{section.items.map((item)=>{const Icon=item.icon;const active=isNavActive(item);return <Link key={item.to+(item.hash??"")} to={item.to as never} hash={item.hash} onClick={()=>setMoreOpen(false)} aria-current={active?"page":undefined} className={cn("flex min-h-11 items-center gap-3 rounded-lg border border-line px-3 py-2 text-sm font-medium text-ink",active?"bg-ink text-paper":"bg-paper hover:bg-sand") }><Icon className="size-4 shrink-0" /><span className="grid min-w-0"><span>{t(item.label,lang)}</span>{item.description?<span className={cn("text-xs font-normal",active?"text-paper/70":"text-muted")}>{t(item.description,lang)}</span>:null}</span></Link>;})}</div>)}</div></div></div>:null}
  </div>;
}
