import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpLeft,
  BarChart3,
  Check,
  ChevronDown,
  ExternalLink,
  GitBranch,
  Globe2,
  Layers3,
  Menu,
  QrCode,
  Search,
  ScanLine,
  Sparkles,
  Smartphone,
  ShoppingBag,
  Store,
  X,
} from "lucide-react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { LangToggle } from "@/components/lang-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { useLang } from "@/lib/lang";
import { COMMERCIAL_FEATURES, COMMERCIAL_PLAN_FEATURES, COMMERCIAL_PLANS, getAnnualDiscountPercent, getCommercialPrice, type BillingInterval } from "@/lib/menu/commercial-catalog";
import { MENU_THEMES, getTheme, normalizeThemeKey } from "@/lib/theme";
import { DEMO_MENU } from "@/lib/menu/demo";
import { MarketingFooter } from "@/components/marketing-footer";
import { MenuunLogo } from "@/components/menuun-logo";
import { MANAGED_SETUP_TURNAROUND_HOURS, managedSetupWhatsAppUrl } from "@/lib/menu/managed-setup";
import { getLiveMenuShowcase, type LiveShowcaseMenu } from "@/lib/menu/live-showcase";
import { SHOWCASE_DISPLAY_NAMES } from "@/lib/menu/live-showcase-core";
import { trackMarketingEvent } from "@/lib/menu/marketing-funnel";
import "./index.css";

export const Route = createFileRoute("/")({
  head: ({ matches }) => {
    const search = matches[matches.length - 1]?.search as Record<string, unknown> | undefined;
    const en = search?.lang === "en";
    const title = en
      ? "Menuun | Digital Menu Platform for Restaurants & Cafés"
      : "Menuun | منصة منيو رقمي للمطاعم والكافيهات";
    const description = en
      ? "Arabic-first digital menus for Saudi restaurants and cafés, with QR links, multi-branch management, Studio publishing, analytics, and growth tools."
      : "منيو رقمي عربي وإنجليزي للمطاعم والكافيهات في السعودية، مع QR ورابط عام وإدارة الفروع والمحتوى والتحليلات وأدوات النمو.";
    const image = "https://www.menuun.com/og.jpg";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:site_name", content: "Menuun" },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:image", content: image },
        { property: "og:image:width", content: "1200" },
        { property: "og:image:height", content: "630" },
        { property: "og:locale", content: en ? "en_US" : "ar_SA" },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
        { name: "twitter:image", content: image },
      ],
    };
  },
  // Live proof: owner's published demo menus, verified server-side.
  // A database hiccup must never take the homepage down with it.
  loader: async (): Promise<{ showcase: LiveShowcaseMenu[] }> => {
    try {
      const result = await getLiveMenuShowcase();
      return { showcase: result.ok ? result.data : [] };
    } catch {
      return { showcase: [] };
    }
  },
  component: Home,
});

const FEATURES = [
  {
    icon: Smartphone,
    ar: "تجربة ضيف واضحة",
    en: "A clear guest experience",
    bodyAr: "من QR إلى الأصناف والسعر والإجراء التالي، بدون طبقات مشتتة.",
    bodyEn: "From QR to products, pricing, and the next action without distracting layers.",
  },
  {
    icon: Store,
    ar: "حضور يحمل هوية مطعمك",
    en: "A presence that feels like your restaurant",
    bodyAr: "اختر من خمسة تصاميم وابدأ من هوية مطعمك، لا من قالب SaaS عام.",
    bodyEn: "Choose from five themes and start from your restaurant identity, not a generic SaaS template.",
  },
  {
    icon: Layers3,
    ar: "تحكم من Studio",
    en: "Control from Studio",
    bodyAr: "حدّث المنيو والفروع والمحتوى من مساحة تشغيل واحدة.",
    bodyEn: "Manage menu content, branches, and publishing from one operating workspace.",
  },
  {
    icon: BarChart3,
    ar: "ذكاء ونمو",
    en: "Intelligence & growth",
    bodyAr: "استخدم البيانات المتاحة لفهم الزيارات ومشاهدة الأصناف واتخاذ قرارات أفضل.",
    bodyEn: "Use available product and visit signals to understand what guests engage with and act on it.",
  },
  {
    icon: GitBranch,
    ar: "فروع ضمن حدود الباقة",
    en: "Branch-aware management",
    bodyAr: "إدارة متعددة الفروع مع الحفاظ على سياق كل فرع.",
    bodyEn: "Manage multiple branches while keeping each branch in its own context.",
  },
  {
    icon: Globe2,
    ar: "عربي أولاً",
    en: "Arabic-first",
    bodyAr: "RTL وLTR من الأساس، مع دعم حقيقي للمحتوى المختلط والأسعار والأرقام.",
    bodyEn: "RTL and LTR from the foundation, including mixed content, prices, and numbers.",
  },
] as const;

const STEPS = [
  {
    n: "01",
    icon: Store,
    ar: "أنشئ مساحة مطعمك",
    en: "Create your restaurant workspace",
    bodyAr: "ابدأ بحسابك ثم جهّز هوية المطعم والمحتوى الأساسي.",
    bodyEn: "Start with your account, then prepare your restaurant identity and core content.",
  },
  {
    n: "02",
    icon: Layers3,
    ar: "ابنِ التجربة",
    en: "Build the experience",
    bodyAr: "أضف الأصناف والأسعار والفروع واختر التصميم المناسب.",
    bodyEn: "Add products, prices, branches, and the visual direction that fits your restaurant.",
  },
  {
    n: "03",
    icon: ScanLine,
    ar: "انشر وشارك",
    en: "Publish & share",
    bodyAr: "استخدم الرابط وQR وراقب الإشارات المتاحة لتطوير التجربة.",
    bodyEn: "Share the public link and QR, then use available signals to improve the experience.",
  },
] as const;


const FAQS = [
  {
    qAr: "كيف تعمل التجربة المجانية لمدة 14 يومًا؟",
    qEn: "How does the 14-day free trial work?",
    aAr: "ابدأ بإنشاء حساب مجانًا، وستحصل على مزايا الباقات المتقدمة لمدة 14 يومًا. بعد انتهاء التجربة يمكنك الاستمرار على الباقة المجانية أو اختيار الباقة المدفوعة المناسبة لك. لا تحتاج إلى طلب ترقية قبل أن تبدأ، ولا يتم تحصيل رسوم تلقائيًا.",
    aEn: "Create your account for free and get access to advanced-plan features for 14 days. After the trial, continue on the free plan or choose the paid plan that fits your restaurant. You do not need to request an upgrade before starting, and no automatic payment is taken.",
  },
  {
    qAr: "هل Menuun مجرد QR Menu؟",
    qEn: "Is Menuun just a QR menu?",
    aAr: "لا. الـQR هو مدخل التجربة. المنصة تجمع الحضور العام للمنيو، إدارة المحتوى والفروع، Studio، التحليلات والذكاء والنمو ضمن منظومة واحدة.",
    aEn: "No. QR is the entry point. The platform brings together the public menu experience, content and branch management, Studio, analytics, intelligence, and growth capabilities.",
  },
  {
    qAr: "هل يدعم العربية والإنجليزية؟",
    qEn: "Does it support Arabic and English?",
    aAr: "نعم. Menuun عربي أولاً مع دعم الإنجليزية وRTL/LTR، فيقرأ ضيفك المنيو بلغته ويبدّل بينهما في أي لحظة.",
    aEn: "Yes. Menuun is Arabic-first with English and RTL/LTR support, so guests read the menu in their language and can switch at any moment.",
  },
  {
    qAr: "هل أستطيع إدارة أكثر من فرع؟",
    qEn: "Can I manage multiple branches?",
    aAr: "نعم، ضمن حدود الباقة المختارة وبسياق فرعي واضح.",
    aEn: "Yes, within the selected plan limits and with branch-aware context.",
  },
  {
    qAr: "هل يمكنني تحديث المنيو دون إعادة طباعة QR؟",
    qEn: "Can I update the menu without reprinting the QR?",
    aAr: "نعم، عند تحديث المحتوى المنشور يبقى الرابط العام هو نقطة الوصول نفسها.",
    aEn: "Yes. When published content is updated, the public link remains the same entry point.",
  },
  {
    qAr: "هل أحتاج خبرة تقنية؟",
    qEn: "Do I need technical experience?",
    aAr: "المنتج مصمم لإدارة المنيو من واجهة Studio دون كتابة كود.",
    aEn: "The product is designed to manage menu content through Studio without writing code.",
  },
  {
    qAr: "ماذا تضيف باقات نمو واحترافي؟",
    qEn: "What do Growth and Pro add?",
    aAr: "تضيف حسب الباقة حدود تشغيل أكبر، وتحليلات أعمق، وMenu Intelligence وOwner Intelligence، وأدوات CRM وملاحظات الضيوف والحملات والاحتفاظ، والاستيراد وميزات ذكاء اصطناعي أوسع.",
    aEn: "Depending on the plan, you get higher operating limits, deeper analytics, Menu Intelligence and Owner Intelligence, CRM, guest feedback, campaigns and retention tools, imports, and expanded AI capabilities.",
  },
  {
    qAr: "هل يمكن الدفع من الموقع الآن؟",
    qEn: "Can I pay online right now?",
    aAr: "الدفع الإلكتروني غير مفعّل حاليًا. يمكنك البدء مجانًا، أما الترقية إلى باقة مدفوعة فتتم عبر طلب مباشر.",
    aEn: "Online payment is not enabled yet. You can start for free; paid upgrades are currently handled by direct request.",
  },
  {
    qAr: "هل يمكنني استكشاف التصاميم قبل الاختيار؟",
    qEn: "Can I explore themes before choosing?",
    aAr: "نعم، يمكنك فتح معاينة التصاميم الخمسة ومقارنة اتجاهاتها. صلاحية نشر التصميم تعتمد على الباقة الفعالة.",
    aEn: "Yes. You can preview all five themes and compare their visual directions. Publishing eligibility depends on the active plan.",
  },
] as const;

function Home() {
  const { lang } = useLang();
  const { showcase } = Route.useLoaderData();
  useEffect(() => {
    trackMarketingEvent({ event: "page_view", page: "home", lang });
    // Once per mount; language switches are not new visits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [demoSearchOpen, setDemoSearchOpen] = useState(false);
  const [demoSearchQuery, setDemoSearchQuery] = useState("");
  const [activeDemoCategory, setActiveDemoCategory] = useState("all");
  const [demoCartCount, setDemoCartCount] = useState(0);
  const [demoCartOpen, setDemoCartOpen] = useState(false);
  const [billingInterval, setBillingInterval] = useState<BillingInterval>("monthly");

  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".menuq-home");
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const targets = root.querySelectorAll<HTMLElement>(
      ".menuq-section-heading, .menuq-journey-card, .menuq-theme-card, .menuq-feature-mini, .menuq-bidi-card, .menuq-step, .menuq-plan-card, .menuq-card",
    );
    if (!("IntersectionObserver" in window) || targets.length === 0) return;

    targets.forEach((element, index) => {
      element.classList.add("menuq-reveal");
      element.style.setProperty("--menuq-reveal-delay", `${(index % 4) * 75}ms`);
    });
    root.dataset.motionReady = "true";

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -48px 0px" });

    targets.forEach((element) => observer.observe(element));
    return () => {
      observer.disconnect();
      delete root.dataset.motionReady;
      targets.forEach((element) => {
        element.classList.remove("menuq-reveal", "is-visible");
        element.style.removeProperty("--menuq-reveal-delay");
      });
    };
  }, []);
  const visibleDemoProducts = useMemo(() => {
    const query = demoSearchQuery.trim().toLocaleLowerCase(lang === "ar" ? "ar-SA" : "en-US");
    return DEMO_MENU.products
      .filter((product) => activeDemoCategory === "all"
        ? (!query && product.isFeatured) || Boolean(query)
        : product.categoryId === activeDemoCategory)
      .filter((product) => !query || [product.nameAr, product.nameEn, product.descriptionAr, product.descriptionEn]
        .some((value) => value?.toLocaleLowerCase(lang === "ar" ? "ar-SA" : "en-US").includes(query)))
      .slice(0, 4);
  }, [activeDemoCategory, demoSearchQuery, lang]);

  useEffect(() => {
    const en = lang === "en";
    const title = en
      ? "Menuun | Digital Menu Platform for Restaurants & Cafés"
      : "Menuun | منصة منيو رقمي للمطاعم والكافيهات";
    const description = en
      ? "Arabic-first digital menus for Saudi restaurants and cafés, with QR links, multi-branch management, Studio publishing, analytics, and growth tools."
      : "منيو رقمي عربي وإنجليزي للمطاعم والكافيهات في السعودية، مع QR ورابط عام وإدارة الفروع والمحتوى والتحليلات وأدوات النمو.";
    document.title = title;
    const tags = [
      ["name", "description", description],
      ["property", "og:site_name", "Menuun"],
      ["property", "og:title", title],
      ["property", "og:description", description],
      ["property", "og:image", "https://www.menuun.com/og.jpg"],
      ["property", "og:image:width", "1200"],
      ["property", "og:image:height", "630"],
      ["property", "og:locale", en ? "en_US" : "ar_SA"],
      ["name", "twitter:card", "summary_large_image"],
      ["name", "twitter:title", title],
      ["name", "twitter:description", description],
      ["name", "twitter:image", "https://www.menuun.com/og.jpg"],
    ] as const;
    for (const [attribute, key, content] of tags) {
      let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
      if (!element) {
        element = document.createElement("meta");
        element.setAttribute(attribute, key);
        document.head.appendChild(element);
      }
      element.content = content;
    }
  }, [lang]);
  // Theme cards use the same preview artwork as the themes page. Local
  // webp copies were removed: binary assets pushed through the file API
  // arrived base64-encoded as text and rendered as broken images live.
  const themeCards = MENU_THEMES;
  const navItems = [
    ["#journey", lang === "ar" ? "تجربة الضيف" : "Guest journey"],
    ["#presence", lang === "ar" ? "هوية المطعم" : "Restaurant presence"],
    ["#control", lang === "ar" ? "التحكم" : "Control"],
    ["#pricing", lang === "ar" ? "الباقات" : "Pricing"],
    ["#faq", lang === "ar" ? "الأسئلة" : "FAQ"],
  ] as const;

  return (
    <main data-platform-chrome className="menuq-home min-h-screen bg-background text-foreground">
      <header className="menuq-nav sticky top-0 z-50 border-b">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
          <Link to="/" className="inline-flex min-h-10 items-center" aria-label="Menuun">
            <MenuunLogo lang={lang} decorative className="h-9 w-auto sm:h-10" />
          </Link>

          <nav className="hidden items-center gap-6 md:flex" aria-label={lang === "ar" ? "التنقل الرئيسي" : "Primary navigation"}>
            {navItems.map(([href, label]) => (
              <a key={href} href={href} className="text-sm text-muted-foreground hover:text-foreground">
                {label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <LangToggle />
            <Button asChild size="sm" variant="ghost">
              <Link to="/login">{lang === "ar" ? "دخول" : "Sign in"}</Link>
            </Button>
            <Button asChild size="sm">
              <Link to="/login" search={{ mode: "signup" } as never}>{lang === "ar" ? "ابدأ مجانًا" : "Start free"}</Link>
            </Button>
            <button
              type="button"
              aria-label={lang === "ar" ? "فتح القائمة" : "Open menu"}
              aria-expanded={mobileOpen}
              className="menuq-icon-button md:hidden"
              onClick={() => setMobileOpen((value) => !value)}
            >
              {mobileOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <nav className="border-t px-4 py-3 md:hidden" aria-label={lang === "ar" ? "التنقل المحمول" : "Mobile navigation"}>
            {navItems.map(([href, label]) => (
              <a key={href} href={href} onClick={() => setMobileOpen(false)} className="block min-h-11 py-3 text-sm">
                {label}
              </a>
            ))}
          </nav>
        )}
      </header>

      <section className="menuq-hero relative overflow-hidden px-4 pb-20 pt-12 sm:px-6 sm:pb-28 sm:pt-20">
        <div className="menuq-hero-grain" aria-hidden="true" />
        <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[.95fr_1.05fr]">
          <div className="relative z-10 max-w-3xl">
            <div className="menuq-kicker mb-5">
              <Sparkles size={15} />
              {lang === "ar" ? "من حضور المطعم إلى نموه" : "From restaurant presence to growth"}
            </div>

            <h1 className="menuq-display">
              {lang === "ar"
                ? "اجعل منيو مطعمك هو بداية التجربة، لا نهايتها."
                : "Make your restaurant menu the beginning of the experience, not the end."}
            </h1>

            <p className="mt-6 max-w-2xl text-lg leading-8 text-muted-foreground sm:text-xl">
              {lang === "ar"
                ? "Menuun منصة منيو QR رقمي للمطاعم والكافيهات، عربي أولاً: منيو يحمل هويتك، تجربة ضيف واضحة، ومساحة Studio تساعدك على الإدارة والفهم والنمو."
                : "Menuun is an Arabic-first QR digital menu platform for restaurants and cafés: a branded menu, a clear guest experience, and Studio tools for management, insight, and growth."}
            </p>

            <div className="mt-8 grid gap-3 sm:grid-cols-2" data-hero-paths>
              <div className="rounded-2xl border bg-background/70 p-4">
                <p className="font-semibold">{lang === "ar" ? "ابنِه بنفسك" : "Build it yourself"}</p>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                  {lang === "ar"
                    ? "أنشئ حسابك، صوّر منيوك الحالي أو أضف أصنافك، وانشر منيو QR برابطك الخاص."
                    : "Create your account, photograph your current menu or add items, and publish your QR menu on your own link."}
                </p>
                <Button asChild size="lg" className="mt-3 w-full">
                  <Link
                    to="/login"
                    search={{ mode: "signup" } as never}
                    onClick={() => trackMarketingEvent({ event: "cta_click", page: "home", source: "hero_self", lang })}
                  >
                    {lang === "ar" ? "ابدأ مجانًا بنفسك" : "Start free yourself"}
                    <ArrowUpLeft className="ms-2" size={18} />
                  </Link>
                </Button>
              </div>
              <div className="rounded-2xl border bg-background/70 p-4">
                <p className="font-semibold">{lang === "ar" ? "نجهّزه عنك" : "We set it up for you"}</p>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                  {lang === "ar"
                    ? `لا وقت للإدخال؟ أرسل صور منيوك ونسلّمك منيو QR جاهزاً للنشر خلال ${MANAGED_SETUP_TURNAROUND_HOURS} ساعة من استلامه كاملاً.`
                    : `No time for data entry? Send your menu photos and we deliver a publish-ready QR menu within ${MANAGED_SETUP_TURNAROUND_HOURS} hours of receiving it complete.`}
                </p>
                <Button asChild size="lg" variant="outline" className="mt-3 w-full">
                  <a
                    href={managedSetupWhatsAppUrl(lang === "ar" ? "ar" : "en")}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackMarketingEvent({ event: "managed_quote_click", page: "home", source: "hero_managed", lang })}
                  >
                    {lang === "ar" ? "اطلب عرضاً عبر واتساب" : "Request a quote on WhatsApp"}
                    <ExternalLink className="ms-2" size={17} />
                  </a>
                </Button>
              </div>
            </div>
            <p className="mt-4 text-sm">
              <Link
                to="/themes/preview"
                className="font-medium underline underline-offset-4"
                onClick={() => trackMarketingEvent({ event: "cta_click", page: "home", source: "hero_demo", lang })}
              >
                {lang === "ar" ? "أو شاهد التجربة والتصاميم أولاً" : "Or explore the experience and themes first"}
              </Link>
            </p>

            <p className="mt-4 max-w-xl text-sm font-medium leading-7 text-muted-foreground">
              {lang === "ar"
                ? "14 يومًا بجميع المزايا المتقدمة مجانًا، ثم اختر الاستمرار في المجاني أو الترقية لاحقًا. لا حاجة لطلب ترقية الآن."
                : "All advanced features are free for 14 days. Then stay on Free or upgrade later. No upgrade request is needed to get started."}
            </p>

            <div className="menuq-proof-row mt-7">
              <div>
                <strong>5</strong>
                <span>{lang === "ar" ? "تصاميم منيو" : "menu themes"}</span>
              </div>
              <div>
                <strong>RTL</strong>
                <span>{lang === "ar" ? "عربي أولاً" : "Arabic-first"}</span>
              </div>
              <div>
                <strong>QR</strong>
                <span>{lang === "ar" ? "ورابط عام" : "and public link"}</span>
              </div>
            </div>
          </div>

          <div className="menuq-hero-stage" aria-label={lang === "ar" ? "معاينة منيو إلكتروني حقيقي" : "Real digital menu preview"}>
            <div className="menuq-live-menu">
              <header className="menuq-live-header">
                <div className="menuq-live-brand">
                  <div className="menuq-live-logo">نَ</div>
                  <div>
                    <strong>{lang === "ar" ? DEMO_MENU.tenant.nameAr : DEMO_MENU.tenant.nameEn}</strong>
                    <span>{lang === "ar" ? DEMO_MENU.tenant.taglineAr : DEMO_MENU.tenant.taglineEn}</span>
                  </div>
                </div>
                <div className="menuq-live-actions">
                  <button type="button" aria-label={lang === "ar" ? "البحث في أصناف المعاينة" : "Search preview menu"} aria-expanded={demoSearchOpen} onClick={() => { setDemoSearchOpen((open) => !open); setDemoSearchQuery(""); }}><Search size={16} /></button>
                  <button type="button" aria-label={lang === "ar" ? `سلة المعاينة، ${demoCartCount} أصناف` : `Preview cart, ${demoCartCount} items`} aria-expanded={demoCartOpen} onClick={() => setDemoCartOpen((open) => !open)} className="menuq-cart-button"><ShoppingBag size={16} /><b>{demoCartCount}</b></button>
                </div>
              </header>

              {demoSearchOpen && (
                <div className="menuq-demo-search">
                  <Search size={16} aria-hidden="true" />
                  <label className="sr-only" htmlFor="menuq-demo-search-input">{lang === "ar" ? "ابحث في أصناف المعاينة" : "Search preview items"}</label>
                  <input id="menuq-demo-search-input" type="search" autoFocus value={demoSearchQuery} onChange={(event) => setDemoSearchQuery(event.target.value)} placeholder={lang === "ar" ? "ابحث عن قهوة أو طبق..." : "Search coffee or dishes..."} />
                  <button type="button" onClick={() => { setDemoSearchQuery(""); setDemoSearchOpen(false); }} aria-label={lang === "ar" ? "إغلاق البحث" : "Close search"}><X size={16} /></button>
                </div>
              )}
              <div className="menuq-live-intro">
                <div>
                  <span className="menuq-live-kicker"><span className="menuq-live-status" /> {lang === "ar" ? "معاينة تفاعلية · فرع العليا" : "Interactive preview · Olaya branch"}</span>
                  <h3>{lang === "ar" ? "أهلاً بك في نَفَس" : "Welcome to Nafas"}</h3>
                  <p>{lang === "ar" ? "خذ لحظتك. اختر قهوتك. واستمتع بتفاصيل صُنعت بهدوء." : "Take your moment. Choose your coffee. Enjoy the details."}</p>
                </div>
                <div className="menuq-live-meta"><Store size={15} /> {lang === "ar" ? "العليا، الرياض" : "Al Olaya, Riyadh"}</div>
              </div>

              <nav className="menuq-live-nav" aria-label={lang === "ar" ? "تصنيفات المنيو" : "Menu categories"}>
                <button type="button" className={activeDemoCategory === "all" ? "active" : ""} aria-pressed={activeDemoCategory === "all"} onClick={() => setActiveDemoCategory("all")}>{lang === "ar" ? "اختياراتنا" : "Featured"}</button>
                {DEMO_MENU.categories.filter((category) => category.id !== "872f4d2a-2963-44a4-bc2e-ab4528292620").map((category) => (
                  <button key={category.id} type="button" className={activeDemoCategory === category.id ? "active" : ""} aria-pressed={activeDemoCategory === category.id} onClick={() => setActiveDemoCategory(category.id)}>{lang === "ar" ? category.nameAr : category.nameEn}</button>
                ))}
              </nav>

              <div className="menuq-live-body">
                <div className="menuq-live-products">
                  <div className="menuq-live-section-title"><div><span>{activeDemoCategory === "all" ? (lang === "ar" ? "اختياراتنا" : "OUR PICKS") : (lang === "ar" ? "التصنيف المحدد" : "SELECTED CATEGORY")}</span><h4>{activeDemoCategory === "all" ? (lang === "ar" ? "أطباق تستحق التجربة" : "Worth discovering") : (lang === "ar" ? DEMO_MENU.categories.find((category) => category.id === activeDemoCategory)?.nameAr : DEMO_MENU.categories.find((category) => category.id === activeDemoCategory)?.nameEn)}</h4></div><small>{visibleDemoProducts.length} {lang === "ar" ? "أصناف ظاهرة" : "shown"}</small></div>
                  <div className="menuq-live-product-grid">
                    {visibleDemoProducts.length ? visibleDemoProducts.map((product, index) => <article key={product.id} className="menuq-live-product"><img src={product.imageUrl || "/demo/nafas-cover.webp"} alt="" className="menuq-live-product-image" loading={index === 0 ? "eager" : "lazy"} decoding="async" fetchPriority={index === 0 ? "high" : "auto"} /><div><h5>{lang === "ar" ? product.nameAr : product.nameEn}</h5><p>{lang === "ar" ? product.descriptionAr : product.descriptionEn}</p><strong>{product.price} {lang === "ar" ? "ر.س" : "SAR"}</strong><button type="button" onClick={() => { setDemoCartCount((count) => count + 1); setDemoCartOpen(true); }} aria-label={lang === "ar" ? `إضافة ${product.nameAr} إلى سلة المعاينة` : `Add ${product.nameEn} to preview cart`}>+</button></div></article>) : <p className="menuq-demo-empty" role="status">{lang === "ar" ? "لا توجد أصناف مطابقة. جرّب كلمة أخرى." : "No matching items. Try another search."}</p>}
                  </div>
                </div>
                <aside className="menuq-live-order">
                  <span className="menuq-live-order-icon"><ShoppingBag size={17} /></span>
                  <strong>{demoCartOpen ? (lang === "ar" ? "سلة المعاينة" : "Preview cart") : (lang === "ar" ? "جرّب المنيو بنفسك" : "Try the menu yourself")}</strong>
                  <p>{demoCartOpen ? (demoCartCount ? (lang === "ar" ? `أضفت ${demoCartCount} من الأصناف إلى معاينتك. لا يتم إرسال طلب حقيقي.` : `${demoCartCount} item(s) added to this preview. No real order is sent.`) : (lang === "ar" ? "أضف صنفًا لتجربة التفاعل." : "Add an item to try the interaction.")) : (lang === "ar" ? "اختر تصنيفًا أو ابحث أو أضف صنفًا لتجربة التفاعل." : "Browse categories, search, or add an item to try the interaction.")}</p>
                  <button type="button" onClick={() => setDemoCartOpen((open) => !open)}>{demoCartOpen ? (lang === "ar" ? "متابعة التصفح" : "Keep browsing") : (lang === "ar" ? "جرّب الإضافة" : "Try adding an item")}<ArrowUpLeft size={14} /></button>
                </aside>
              </div>
              <footer className="menuq-live-footer"><span><ScanLine size={14} /> {lang === "ar" ? "بيانات توضيحية لتجربة المنيو" : "Illustrative menu preview"}</span><span>{lang === "ar" ? "ليست عملية طلب حقيقية" : "No real order is placed"}</span></footer>
            </div>
          </div>
        </div>
      </section>

      {showcase.length ? (
        <section id="live-menus" className="border-t px-4 py-16 sm:px-6 sm:py-20" aria-labelledby="live-menus-title">
          <div className="mx-auto max-w-7xl">
            <div className="max-w-3xl">
              <p className="menuq-eyebrow">{lang === "ar" ? "دليل حي" : "LIVE PROOF"}</p>
              <h2 id="live-menus-title" className="menuq-section-title mt-3">
                {lang === "ar" ? "منيوهات منشورة فعلاً — افتحها كما يراها الضيف." : "Actually published menus — open them as a guest would."}
              </h2>
              <p className="mt-4 leading-7 text-muted-foreground">
                {lang === "ar"
                  ? "هذه مساحاتنا التجريبية المنشورة على Menuun بروابطها الحقيقية، لا صوراً ولا شهادات. امسح، تصفح، وجرّب بنفسك قبل أن تسجل."
                  : "These are our own published demo workspaces on Menuun, at their real links — no screenshots, no testimonials. Browse and try them yourself before signing up."}
              </p>
            </div>
            <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {showcase.map((menu) => {
                const themeKey = normalizeThemeKey(menu.themeKey);
                const themeName = themeKey ? getTheme(themeKey).name : null;
                const override = SHOWCASE_DISPLAY_NAMES[menu.slug];
                const displayName = override ? (lang === "ar" ? override.ar : override.en) : lang === "ar" ? menu.nameAr : (menu.nameEn || menu.nameAr);
                return (
                  <article key={menu.slug} className="menuq-card">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-semibold">{displayName}</h3>
                        <p className="mt-1 text-sm text-muted-foreground" dir="ltr">menuun.com{menu.href}</p>
                      </div>
                      <span className="inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-medium">
                        <span className="size-1.5 rounded-full bg-good" aria-hidden="true" />
                        {lang === "ar" ? "منشور" : "Live"}
                      </span>
                    </div>
                    <p className="mt-3 text-sm leading-6 text-muted-foreground">
                      {menu.productCount.toLocaleString(lang === "ar" ? "ar-SA" : "en-US")} {lang === "ar" ? "صنفاً متاحاً" : "available items"}
                      {themeName ? <> · {lang === "ar" ? `تصميم ${themeName.ar}` : `${themeName.en} theme`}</> : null}
                    </p>
                    <Button asChild variant="outline" className="mt-4 w-full">
                      <a
                        href={menu.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => trackMarketingEvent({ event: "live_menu_click", page: "home", source: "live_menu", lang })}
                      >
                        {lang === "ar" ? "افتح المنيو الحي" : "Open the live menu"}
                        <ExternalLink className="ms-2" size={16} />
                      </a>
                    </Button>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      ) : null}

      <section id="journey" className="border-y bg-muted/25 px-4 py-20 sm:px-6 sm:py-24">
        <div className="mx-auto max-w-7xl">
          <div className="menuq-section-heading">
            <div>
              <p className="menuq-eyebrow">{lang === "ar" ? "رحلة الضيف" : "THE GUEST JOURNEY"}</p>
              <h2 className="menuq-section-title">
                {lang === "ar" ? "من المسح إلى الاختيار، كل خطوة لها مكان." : "From scan to choice, every step has a place."}
              </h2>
            </div>
            <p className="max-w-xl leading-7 text-muted-foreground">
              {lang === "ar"
                ? "لا نعرض لك صورة داخل جهاز. نعرض منيو إلكترونيًا حيًا: هوية واضحة، اكتشاف سريع، معلومات قابلة للقراءة، ثم إجراء طلب واضح."
                : "This is not a device mockup. It is a living digital menu: clear identity, fast discovery, readable information, and an obvious order action."}
            </p>
          </div>

          <div className="menuq-journey-grid mt-12">
            <article className="menuq-journey-card menuq-journey-card-dark">
              <div className="flex items-center justify-between">
                <span className="menuq-index">01</span>
                <QrCode size={20} />
              </div>
              <h3>{lang === "ar" ? "QR أو رابط مباشر" : "QR or direct link"}</h3>
              <p>{lang === "ar" ? "نقطة دخول بسيطة، ثم تبدأ التجربة الحقيقية." : "A simple entry point, then the real experience begins."}</p>
            </article>

            <article className="menuq-journey-card">
              <div className="flex items-center justify-between">
                <span className="menuq-index">02</span>
                <Layers3 size={20} />
              </div>
              <h3>{lang === "ar" ? "هوية المطعم والمحتوى" : "Restaurant identity & content"}</h3>
              <p>{lang === "ar" ? "الاسم، الصورة، التصنيفات، الوصف والسعر تعمل معًا بدل التزاحم." : "Name, imagery, categories, description, and price work together instead of competing."}</p>
            </article>

            <article className="menuq-journey-card">
              <div className="flex items-center justify-between">
                <span className="menuq-index">03</span>
                <ArrowUpLeft size={20} />
              </div>
              <h3>{lang === "ar" ? "الإجراء التالي" : "The next action"}</h3>
              <p>{lang === "ar" ? "عندما تكون هناك وسيلة طلب أو تواصل مهيأة، تظهر في المكان المناسب بدل أن تشتت التصفح." : "When an order or contact action is configured, it appears where it helps rather than interrupting discovery."}</p>
            </article>
          </div>
        </div>
      </section>

      <section id="presence" className="px-4 py-20 sm:px-6 sm:py-24">
        <div className="mx-auto max-w-7xl">
          <div className="menuq-section-heading">
            <div>
              <p className="menuq-eyebrow">{lang === "ar" ? "هوية المطعم" : "RESTAURANT PRESENCE"}</p>
              <h2 className="menuq-section-title">
                {lang === "ar" ? "خمسة تصاميم. تجربة واحدة تحمل اسم مطعمك." : "Five directions. One experience that carries your restaurant."}
              </h2>
            </div>
            <Button asChild variant="outline">
              <Link to="/themes/preview">{lang === "ar" ? "استكشف كل التصاميم" : "Explore all themes"}</Link>
            </Button>
          </div>

          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {themeCards.map((theme) => (
              <article key={theme.key} className="menuq-theme-card">
                <Link
                  to="/themes/preview"
                  search={{ theme: theme.key } as never}
                  className="block"
                  aria-label={lang === "ar" ? `استكشف تصميم ${theme.name.ar}` : `Explore the ${theme.name.en} theme`}
                >
                  <div className="menuq-theme-image">
                    <img
                      src={theme.preview.image}
                      width={960}
                      height={720}
                      alt={lang === "ar" ? `صورة تعبر عن تصميم ${theme.name.ar}` : `${theme.name.en} theme visual`}
                      className="h-full w-full object-cover"
                      loading="lazy"
                      decoding="async"
                    />
                    <span>{lang === "ar" ? theme.name.ar : theme.name.en}</span>
                  </div>
                  <div className="p-5">
                    <h3>{lang === "ar" ? theme.name.ar : theme.name.en}</h3>
                    <p>{lang === "ar" ? theme.promise.ar : theme.promise.en}</p>
                    <span className="menuq-theme-link">{lang === "ar" ? "استكشف التصميم" : "Explore theme"} <ArrowUpLeft size={14} /></span>
                  </div>
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="control" className="menuq-control-section px-4 py-20 sm:px-6 sm:py-24">
        <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[.85fr_1.15fr]">
          <div>
            <p className="menuq-eyebrow">{lang === "ar" ? "منصة التشغيل" : "THE OPERATING LAYER"}</p>
            <h2 className="menuq-section-title mt-3">
              {lang === "ar" ? "الضيف يرى المنيو. أنت ترى الصورة الأكبر." : "Guests see the menu. You see the bigger picture."}
            </h2>
            <p className="mt-5 max-w-xl text-lg leading-8 text-muted-foreground">
              {lang === "ar"
                ? "Studio ليس لوحة أرقام للعرض فقط. هو مساحة العمل التي تربط المحتوى والفروع والنشر والإشارات المتاحة من تجربة الضيف."
                : "Studio is not a dashboard made for screenshots. It is the workspace connecting content, branches, publishing, and available guest signals."}
            </p>

            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              {FEATURES.slice(2, 6).map(({ icon: Icon, ar, en, bodyAr, bodyEn }) => (
                <article key={en} className="menuq-feature-mini">
                  <Icon size={19} />
                  <div>
                    <h3>{lang === "ar" ? ar : en}</h3>
                    <p>{lang === "ar" ? bodyAr : bodyEn}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>

          <div className="menuq-studio-frame" aria-label={lang === "ar" ? "معاينة مساحة التحليلات" : "Studio analytics preview"}>
            <div className="menuq-studio-top">
              <span>Studio</span>
              <span>{lang === "ar" ? "معاينة توضيحية" : "Illustrative preview"}</span>
            </div>
            <div className="menuq-analytics-visual">
              <span className="sr-only">Guest signals / إشارات الضيوف</span>
              <svg viewBox="0 0 640 480" role="img" aria-label={lang === "ar" ? "لوحة تحليلات توضيحية: زيارات ومشاهدات منتجات ومسح رموز" : "Illustrative analytics: visits, product views and QR scans"} className="h-full w-full">
                <rect width="640" height="480" fill="#132820" />
                {[
                  { label: lang === "ar" ? "زيارات المنيو" : "Menu visits", value: "1,248", x: 32 },
                  { label: lang === "ar" ? "مشاهدات الأصناف" : "Item views", value: "3,906", x: 232 },
                  { label: lang === "ar" ? "مسح QR" : "QR scans", value: "486", x: 432 },
                ].map((card) => (
                  <g key={card.label}>
                    <rect x={card.x} y="32" width="176" height="104" rx="16" fill="#1b362b" />
                    <text x={card.x + 88} y="78" textAnchor="middle" fill="#f3ead9" fontSize="30" fontWeight="700">{card.value}</text>
                    <text x={card.x + 88} y="112" textAnchor="middle" fill="#b9c8bd" fontSize="15">{card.label}</text>
                  </g>
                ))}
                {[120, 170, 145, 205, 185, 240, 225].map((h, i) => (
                  <rect key={i} x={64 + i * 76} y={420 - h} width="44" height={h} rx="8" fill={i === 5 ? "#d5f05c" : "#3f7a5e"} />
                ))}
                <line x1="40" y1="420" x2="600" y2="420" stroke="#33544a" strokeWidth="2" />
              </svg>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y bg-background px-4 py-20 sm:px-6 sm:py-24">
        <div className="mx-auto max-w-7xl">
          <div className="max-w-3xl">
            <p className="menuq-eyebrow">{lang === "ar" ? "ميزة يصعب إضافتها لاحقًا" : "A foundation that is hard to bolt on later"}</p>
            <h2 className="menuq-section-title mt-3">
              {lang === "ar" ? "العربية ليست طبقة ترجمة فوق واجهة إنجليزية." : "Arabic is not a translation layer over an English interface."}
            </h2>
            <p className="mt-5 text-lg leading-8 text-muted-foreground">
              {lang === "ar"
                ? "نختبر المحتوى العربي والإنجليزي والمختلط والأرقام والأسعار واتجاهات القراءة ضمن نفس التجربة. هذا مهم خصوصًا عندما يكون المطعم سعوديًا والضيف قد ينتقل بين اللغتين في لحظة واحدة."
                : "Arabic, English, mixed-direction content, numbers, and prices are treated as one experience. That matters when a Saudi restaurant serves guests who may switch language in the same session."}
            </p>
          </div>

          <div className="menuq-bidi-grid mt-10">
            <div className="menuq-bidi-card" dir="rtl">
              <span>AR</span>
              <strong>كبسة لحم — 68 ر.س</strong>
              <p>أرز بسمتي، لحم مطهو ببطء، صلصة طماطم.</p>
            </div>
            <div className="menuq-bidi-card" dir="ltr">
              <span>EN</span>
              <strong>Lamb Kabsa — 68 SAR</strong>
              <p>Basmati rice, slow-cooked lamb, tomato sauce.</p>
            </div>
            <div className="menuq-bidi-card menuq-bidi-card-mixed">
              <span>MIX</span>
              <strong dir="auto">Special: كبسة لحم 68 SAR</strong>
              <p dir="auto">Arabic name, Latin price, and a clear reading order.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-foreground px-4 py-20 text-background sm:px-6 sm:py-24">
        <div className="mx-auto max-w-7xl">
          <div className="max-w-2xl">
            <p className="menuq-eyebrow menuq-eyebrow-light">{lang === "ar" ? "كيف تعمل" : "HOW IT WORKS"}</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-5xl">
              {lang === "ar" ? "مسار بسيط من الإعداد إلى QR." : "A simple path from setup to QR."}
            </h2>
          </div>

          <div className="mt-12 grid gap-4 md:grid-cols-3">
            {STEPS.map(({ n, icon: Icon, ar, en, bodyAr, bodyEn }) => (
              <article key={n} className="menuq-step">
                <div className="flex items-center justify-between">
                  <span>{n}</span>
                  <Icon size={21} />
                </div>
                <h3>{lang === "ar" ? ar : en}</h3>
                <p>{lang === "ar" ? bodyAr : bodyEn}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="pricing" className="px-4 py-20 sm:px-6 sm:py-24">
        <div className="mx-auto max-w-7xl">
          <div className="max-w-3xl">
            <p className="menuq-eyebrow">{lang === "ar" ? "ابدأ بلا مخاطرة" : "START WITHOUT PRESSURE"}</p>
            <h2 className="menuq-section-title mt-3">
              {lang === "ar" ? "جرّب كل المزايا أولًا، ثم اختر ما يناسبك." : "Try every feature first, then choose what fits."}
            </h2>
          </div>

          <div className="menuq-billing-toggle mt-8" role="group" aria-label={lang === "ar" ? "دورة الفوترة" : "Billing interval"}>
            <button type="button" aria-pressed={billingInterval === "monthly"} onClick={() => setBillingInterval("monthly")} className={billingInterval === "monthly" ? "active" : ""}>{lang === "ar" ? "شهري" : "Monthly"}</button>
            <button type="button" aria-pressed={billingInterval === "annual"} onClick={() => setBillingInterval("annual")} className={billingInterval === "annual" ? "active" : ""}>{lang === "ar" ? "سنوي — شهران مجانًا" : "Annual — 2 months free"}</button>
            <span aria-live="polite" className="sr-only">{lang === "ar" ? (billingInterval === "annual" ? "عرض الأسعار السنوية" : "عرض الأسعار الشهرية") : (billingInterval === "annual" ? "Showing annual prices" : "Showing monthly prices")}</span>
          </div>

          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {COMMERCIAL_PLANS.map((plan) => {
              const price = getCommercialPrice(plan, billingInterval);
              const annualDiscount = getAnnualDiscountPercent(plan);
              return (
              <article key={plan.code} className={`menuq-plan-card ${plan.recommended ? "menuq-plan-featured" : ""}`}>
                <div className="flex items-center justify-between gap-3">
                  <h3>{lang === "ar" ? plan.nameAr : plan.nameEn}</h3>
                  {plan.recommended && (
                    <span className="rounded-full border px-2 py-1 text-[10px]">
                      {lang === "ar" ? "موصى به" : "Recommended"}
                    </span>
                  )}
                </div>
                <div className="mt-5 text-4xl font-semibold">
                  {price === 0 ? (lang === "ar" ? "مجانًا" : "Free") : price}
                  {price > 0 ? <span className="text-sm font-normal text-muted-foreground"> {lang === "ar" ? (billingInterval === "annual" ? "ريال / سنة" : "ريال / شهر") : (billingInterval === "annual" ? "SAR / year" : "SAR / month")}</span> : null}
                </div>
                {billingInterval === "annual" && annualDiscount > 0 ? <p className="mt-2 text-xs font-semibold text-accent">{lang === "ar" ? `خصم ${annualDiscount}% سنويًا` : `${annualDiscount}% annual saving`}</p> : null}
                <ul className="mt-6 space-y-3 text-sm">
                  <li><Check size={17} />{lang === "ar" ? `${plan.maxBranches} فرع` : `${plan.maxBranches} branch${plan.maxBranches === 1 ? "" : "es"}`}</li>
                  <li><Check size={17} />{plan.code === "pro" ? (lang === "ar" ? "أصناف غير محدودة" : "Unlimited products") : (lang === "ar" ? `${plan.maxProducts.toLocaleString("ar-SA")} صنف` : `${plan.maxProducts.toLocaleString("en-US")} products`)}</li>
                  <li><Check size={17} />{lang === "ar" ? `${plan.maxTeamMembers} أعضاء فريق` : `${plan.maxTeamMembers} team members`}</li>
                </ul>
                <div className="mt-5 grid gap-2 border-t pt-5">
                  {COMMERCIAL_PLAN_FEATURES[plan.code].map((feature) => (
                    <div key={feature.en} className="flex gap-2 text-xs leading-5 text-muted-foreground">
                      <Check size={14} className="mt-0.5 shrink-0" />
                      <span>{lang === "ar" ? feature.ar : feature.en}</span>
                    </div>
                  ))}
                </div>
                <Button asChild className="mt-7 w-full">
<Link to="/login" search={{ mode: "signup", plan: plan.code } as never} onClick={() => trackMarketingEvent({ event: "cta_click", page: "home", source: "pricing_plan", lang, plan: plan.code })}>{lang === "ar" ? "ابدأ مجانًا" : "Start free"}</Link>
                </Button>
              </article>
              );
            })}
          </div>

          <p className="mt-5 max-w-3xl text-sm leading-7 text-muted-foreground">
            {lang === "ar" ? "ابدأ مجانًا مع تجربة كاملة لمدة 14 يومًا. بعدها يمكنك البقاء على المجاني أو اختيار باقة مدفوعة من داخل حسابك. لا يوجد تحصيل تلقائي، والدفع الإلكتروني غير مفعّل حاليًا." : "Start free with full access for 14 days. Afterward, stay on Free or choose a paid plan from your account. There is no automatic charge, and online payments are not enabled yet."}
            {" "}<Link to="/pricing" className="font-semibold underline underline-offset-4">{lang === "ar" ? "عرض الأسعار والتفاصيل كاملة" : "View full pricing and details"}</Link>
          </p>

          <div className="menuq-card mt-8">
            <p className="font-medium">{lang === "ar" ? "المميزات الأساسية في جميع الباقات" : "Core features in every plan"}</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {COMMERCIAL_FEATURES[lang].map((feature) => (
                <div key={feature} className="flex gap-2 text-sm text-muted-foreground">
                  <Check size={16} className="shrink-0" />
                  {feature}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="border-y bg-muted/25 px-4 py-20 sm:px-6 sm:py-24">
        <div className="mx-auto grid max-w-7xl items-center gap-8 rounded-[2rem] border bg-background p-7 md:grid-cols-[1fr_auto] md:p-10">
          <div>
            <p className="menuq-eyebrow">{lang === "ar" ? "جاهز للبداية" : "READY TO START"}</p>
            <h2 className="menuq-section-title mt-3">
              {lang === "ar" ? "لا تجعل منيوك مجرد صفحة. اجعله حضور مطعمك." : "Do not make your menu just a page. Make it your restaurant presence."}
            </h2>
            <p className="mt-4 max-w-2xl leading-7 text-muted-foreground">
              {lang === "ar"
                ? "ابدأ مجانًا، ثم ابنِ التجربة التي تريد أن يراها ضيوفك."
                : "Start free, then build the experience you want your guests to see."}
            </p>
          </div>
          <Button asChild size="lg">
            <Link to="/login" search={{ mode: "signup" } as never}>
              {lang === "ar" ? "ابدأ مجانًا" : "Start free"}
              <ArrowUpLeft className="ms-2" size={18} />
            </Link>
          </Button>
        </div>
      </section>

      <section id="trust" className="border-t px-4 py-20 sm:px-6 sm:py-24" aria-labelledby="trust-title">
        <div className="mx-auto max-w-7xl">
          <div className="max-w-3xl">
            <p className="menuq-eyebrow">{lang === "ar" ? "ثقة بلا مبالغة" : "TRUST WITHOUT THE HYPE"}</p>
            <h2 id="trust-title" className="menuq-section-title mt-3">
              {lang === "ar" ? "جرّب بنفسك قبل أن تلتزم بأي شيء." : "Try it yourself before committing to anything."}
            </h2>
            <p className="mt-5 text-lg leading-8 text-muted-foreground">
              {lang === "ar"
                ? "لا نعرض شهادات أو أرقاماً لا نستطيع إثباتها. هذه ضمانات تشغيلية تستطيع التحقق منها بنفسك من أول يوم:"
                : "We do not display testimonials or numbers we cannot prove. These are operational guarantees you can verify yourself from day one:"}
            </p>
          </div>
          <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
            {[
              { titleAr: "14 يوماً بكل المزايا", titleEn: "14 days, every feature", bodyAr: "تجربة كاملة بمزايا الباقات المتقدمة، ثم تختار الاستمرار مجاناً أو الترقية.", bodyEn: "A full trial of the advanced-plan features, then stay free or upgrade." },
              { titleAr: "لا تحصيل تلقائي", titleEn: "No automatic charge", bodyAr: "انتهاء التجربة لا يخصم منك شيئاً؛ الترقية تتم بطلبك الصريح فقط.", bodyEn: "The trial ending charges you nothing; upgrading happens only at your explicit request." },
              { titleAr: "دعم واتساب مباشر", titleEn: "Direct WhatsApp support", bodyAr: "تواصل معنا على واتساب لأي سؤال عن الإعداد أو الباقات.", bodyEn: "Reach us on WhatsApp with any setup or plan question." },
              { titleAr: "5 تصاميم · لغتان", titleEn: "5 themes · 2 languages", bodyAr: "كل التصاميم الخمسة متاحة في كل الباقات، بعربية RTL وإنجليزية LTR.", bodyEn: "All five themes on every plan, in Arabic RTL and English LTR." },
            ].map((item) => (
              <article key={item.titleEn} className="menuq-card">
                <h3 className="font-semibold">{lang === "ar" ? item.titleAr : item.titleEn}</h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{lang === "ar" ? item.bodyAr : item.bodyEn}</p>
              </article>
            ))}
          </div>
          <div className="menuq-card mt-5 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <h3 className="font-semibold">{lang === "ar" ? "نجهّز منيوك عنك" : "We set up your menu for you"}</h3>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
                {lang === "ar"
                  ? `أرسل صور منيوك الحالي أو ملفه عبر واتساب، ونسلّمك منيواً رقمياً جاهزاً للنشر خلال ${MANAGED_SETUP_TURNAROUND_HOURS} ساعة من استلامه كاملاً. اطلب عرضاً وسنرد بالسعر قبل أي التزام.`
                  : `Send photos or a file of your current menu on WhatsApp, and we deliver a publish-ready digital menu within ${MANAGED_SETUP_TURNAROUND_HOURS} hours of receiving it complete. Request a quote and we reply with the price before any commitment.`}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <Button asChild>
                <a href={managedSetupWhatsAppUrl(lang === "ar" ? "ar" : "en")} target="_blank" rel="noopener noreferrer" onClick={() => trackMarketingEvent({ event: "managed_quote_click", page: "home", source: "trust_managed", lang })}>{lang === "ar" ? "اطلب عرضاً عبر واتساب" : "Request a quote on WhatsApp"}</a>
              </Button>
              <Button asChild variant="outline">
                <Link to="/pricing">{lang === "ar" ? "تفاصيل الإعداد المُدار" : "Managed setup details"}</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section id="faq" className="px-4 py-20 sm:px-6 sm:py-24">
        <div className="mx-auto max-w-4xl">
          <p className="menuq-eyebrow">FAQ</p>
          <h2 className="menuq-section-title mt-3">
            {lang === "ar" ? "أسئلة قبل أن تبدأ." : "Questions before you start."}
          </h2>
          <div className="mt-8 divide-y rounded-2xl border">
            {FAQS.map(({ qAr, qEn, aAr, aEn }) => (
              <details key={qEn} className="group p-5">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 font-medium">
                  <span>{lang === "ar" ? qAr : qEn}</span>
                  <ChevronDown className="transition-transform group-open:rotate-180" size={18} aria-hidden="true" />
                </summary>
                <p className="mt-3 text-sm leading-7 text-muted-foreground">
                  {lang === "ar" ? aAr : aEn}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <MarketingFooter />    </main>
  );
}
