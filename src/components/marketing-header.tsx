import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Menu, X } from "lucide-react";
import { LangToggle } from "@/components/lang-toggle";
import { MenuunLogo } from "@/components/menuun-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { useLang } from "@/lib/lang";

/**
 * Single marketing header shared by home, pricing, themes and login.
 * Before batch A each surface rolled its own header (different links,
 * a shrunken logo on home, no sign-in on pricing/themes). The logo is
 * fixed at h-11 and never squeezed: on small screens the language/theme
 * toggles and sign-in move into the menu instead of crowding the bar.
 * Every interactive target is at least 44px tall.
 */
export function MarketingHeader({
  anchorLinks,
}: {
  /** Optional in-page anchors (home sections), shown after route links. */
  anchorLinks?: readonly (readonly [string, string])[];
}) {
  const { lang } = useLang();
  const ar = lang === "ar";
  const [mobileOpen, setMobileOpen] = useState(false);

  const routeLinks = [
    { to: "/themes", label: ar ? "التصاميم" : "Themes" },
    { to: "/pricing", label: ar ? "الأسعار" : "Pricing" },
  ] as const;
  const linkClass =
    "inline-flex min-h-11 items-center px-1 text-sm text-muted-foreground transition-colors hover:text-foreground";

  return (
    <header className="sticky top-0 z-50 border-b border-line/70 bg-paper/90 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <Link
          to="/"
          aria-label={ar ? "Menuun — الصفحة الرئيسية" : "Menuun — home"}
          className="inline-flex min-h-11 shrink-0 items-center"
        >
          <MenuunLogo lang={lang} decorative className="h-11 w-auto shrink-0" />
        </Link>

        <nav
          className="hidden items-center gap-5 md:flex"
          aria-label={ar ? "التنقل الرئيسي" : "Primary navigation"}
        >
          {routeLinks.map((item) => (
            <Link key={item.to} to={item.to} className={linkClass}>
              {item.label}
            </Link>
          ))}
          {anchorLinks?.map(([href, label]) => (
            <a key={href} href={href} className={linkClass}>
              {label}
            </a>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <span className="hidden items-center gap-2 sm:flex">
            <ThemeToggle className="size-11" />
            <LangToggle className="h-11 [&>button]:h-10" />
          </span>
          <Link
            to="/login"
            className="hidden min-h-11 items-center rounded-xl px-3 text-sm font-medium text-ink transition-colors hover:bg-sand md:inline-flex"
          >
            {ar ? "دخول" : "Sign in"}
          </Link>
          <Link
            to="/login"
            search={{ mode: "signup" } as never}
            className="inline-flex min-h-11 items-center rounded-xl bg-ink px-4 text-sm font-medium text-paper"
          >
            {ar ? "ابدأ مجانًا" : "Start free"}
          </Link>
          <button
            type="button"
            aria-label={ar ? "فتح القائمة" : "Open menu"}
            aria-expanded={mobileOpen}
            className="inline-flex size-11 items-center justify-center rounded-xl text-ink md:hidden"
            onClick={() => setMobileOpen((value) => !value)}
          >
            {mobileOpen ? <X size={20} aria-hidden="true" /> : <Menu size={20} aria-hidden="true" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          className="border-t border-line/70 px-4 py-2 md:hidden"
          aria-label={ar ? "التنقل المحمول" : "Mobile navigation"}
        >
          {routeLinks.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className="flex min-h-11 items-center text-sm"
            >
              {item.label}
            </Link>
          ))}
          {anchorLinks?.map(([href, label]) => (
            <a
              key={href}
              href={href}
              onClick={() => setMobileOpen(false)}
              className="flex min-h-11 items-center text-sm"
            >
              {label}
            </a>
          ))}
          <Link
            to="/login"
            onClick={() => setMobileOpen(false)}
            className="flex min-h-11 items-center text-sm"
          >
            {ar ? "تسجيل الدخول" : "Sign in"}
          </Link>
          <div className="flex items-center gap-2 border-t border-line/70 py-3 sm:hidden">
            <ThemeToggle className="size-11" />
            <LangToggle className="h-11 [&>button]:h-10" />
          </div>
        </nav>
      )}
    </header>
  );
}
