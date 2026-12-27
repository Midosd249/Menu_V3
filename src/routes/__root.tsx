import { createRootRoute, HeadContent, Link, Outlet, Scripts, useRouterState } from "@tanstack/react-router";
import { MenuunLogo } from "@/components/menuun-logo";
import { AuthProvider } from "@/lib/auth/provider";
import { PreviewHostBridge } from "@/components/preview-host-bridge";
import { LangProvider, useLang } from "@/lib/lang";
import rootMenuCss from "../css-bundles/root-menu.css?url";
import rootPlatformCss from "../css-bundles/root-platform.css?url";

const APP_NAME = "Menuun";
const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env;
const searchConsoleVerification = env?.VITE_GOOGLE_SITE_VERIFICATION?.trim();

export const Route = createRootRoute({
  head: ({ matches }) => {
    // Published-menu guests do not need platform/homepage/Studio CSS.
    const isPublicMenu = matches.some((match) => match.routeId.startsWith("/m/"));
    return {
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: APP_NAME },
      { name: "theme-color", content: "#344331" },
      { name: "color-scheme", content: "light dark" },
      { name: "description", content: "منصة المنيو الرقمية للمطاعم السعودية" },
      ...(searchConsoleVerification ? [{ name: "google-site-verification", content: searchConsoleVerification }] : []),
    ],
    links: [
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "preconnect", href: "https://cdn.jsdelivr.net", crossOrigin: "anonymous" },
      { rel: "dns-prefetch", href: "https://cdn.jsdelivr.net" },
      { rel: "stylesheet", href: isPublicMenu ? rootMenuCss : rootPlatformCss },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/menuun-app-icon.svg" },
    ],
    };
  },
  component: RootDocument,
  notFoundComponent: NotFoundPage,
});

function RootDocument() {
  const search = useRouterState({ select: (state) => state.location.searchStr });
  const locale = new URLSearchParams(search).get("lang") === "en" ? "en" : "ar";
  return (
    <html lang={locale} dir={locale === "ar" ? "rtl" : "ltr"} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `try { var storedTheme = localStorage.getItem("menu-theme"); var darkTheme = storedTheme === "dark" || (storedTheme !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches); document.documentElement.setAttribute("data-platform-theme", darkTheme ? "dark" : "light"); } catch { document.documentElement.setAttribute("data-platform-theme", window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"); }` }} />
        <HeadContent />
      </head>
      <body>
        <PreviewHostBridge />
        <AuthProvider>
          <LangProvider initialLang={locale}><Outlet /></LangProvider>
        </AuthProvider>
        <Scripts />
      </body>
    </html>
  );
}

/** Branded Arabic-first 404 with a way back, instead of the bare
 * framework "Not Found" text guests used to land on. */
function NotFoundPage() {
  const { lang } = useLang();
  const ar = lang === "ar";
  const links = [
    { to: "/", label: ar ? "الصفحة الرئيسية" : "Home", primary: true },
    { to: "/themes", label: ar ? "التصاميم" : "Themes", primary: false },
    { to: "/pricing", label: ar ? "الأسعار" : "Pricing", primary: false },
    { to: "/login", label: ar ? "تسجيل الدخول" : "Sign in", primary: false },
  ] as const;
  return (
    <main data-platform-chrome className="flex min-h-dvh flex-col items-center justify-center bg-paper px-5 py-16 text-center text-ink">
      <Link to="/" aria-label={ar ? "Menuun — الصفحة الرئيسية" : "Menuun — home"} className="inline-flex min-h-11 items-center">
        <MenuunLogo lang={lang} decorative className="h-11 w-auto" />
      </Link>
      <p className="mt-10 font-display text-6xl font-semibold tracking-tight" aria-hidden="true">404</p>
      <h1 className="mt-4 font-display text-2xl font-semibold">
        {ar ? "هذه الصفحة غير موجودة" : "This page does not exist"}
      </h1>
      <p className="mt-3 max-w-md text-sm leading-7 text-muted">
        {ar
          ? "ربما تغيّر الرابط أو كُتب بشكل غير صحيح. جرّب أحد الروابط التالية، أو أنشئ حسابك وابدأ منيوك الرقمي مجانًا."
          : "The link may have changed or been mistyped. Try one of these links, or create your account and start your digital menu for free."}
      </p>
      <nav aria-label={ar ? "روابط مفيدة" : "Useful links"} className="mt-8 flex flex-wrap items-center justify-center gap-2">
        {links.map((link) => (
          <Link
            key={link.to}
            to={link.to}
            className={link.primary
              ? "inline-flex min-h-11 items-center rounded-xl bg-ink px-5 text-sm font-medium text-paper"
              : "inline-flex min-h-11 items-center rounded-xl border border-line px-5 text-sm font-medium text-ink"}
          >
            {link.label}
          </Link>
        ))}
        <Link
          to="/login"
          search={{ mode: "signup" } as never}
          className="inline-flex min-h-11 items-center rounded-xl border border-line px-5 text-sm font-medium text-ink"
        >
          {ar ? "إنشاء حساب" : "Create account"}
        </Link>
      </nav>
    </main>
  );
}
