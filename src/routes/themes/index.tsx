import { ArrowUpLeft, Check, QrCode, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useLang } from "@/lib/lang";
import { MENU_THEMES } from "@/lib/theme";
import { MarketingHeader } from "@/components/marketing-header";
import { MarketingFooter } from "@/components/marketing-footer";
import { trackMarketingEvent } from "@/lib/menu/marketing-funnel";

export const Route = createFileRoute("/themes/")({
  head: ({ matches }) => {
    const search = matches[matches.length - 1]?.search as Record<string, unknown> | undefined;
    const en = search?.lang === "en";
    const title = en ? "Menu themes | Menuun" : "تصاميم المنيو | Menuun";
    const description = en
      ? "Five bilingual digital-menu themes for Saudi restaurants and cafes — Essential, Gather, Noir, Taste and Gallery — all included in every plan, switchable without losing your items."
      : "خمسة تصاميم منيو رقمي ثنائية اللغة للمطاعم والكافيهات السعودية — أساسي ولَمّة ونوار ومذاق وغاليري — متاحة في كل الباقات وقابلة للتبديل دون فقدان أصنافك.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:site_name", content: "Menuun" },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:url", content: en ? "https://www.menuun.com/themes?lang=en" : "https://www.menuun.com/themes" },
        { property: "og:image", content: "https://www.menuun.com/og.jpg" },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
        { name: "twitter:image", content: "https://www.menuun.com/og.jpg" },
      ],
      links: [
        { rel: "canonical", href: en ? "https://www.menuun.com/themes?lang=en" : "https://www.menuun.com/themes" },
        { rel: "alternate", hrefLang: "ar", href: "https://www.menuun.com/themes" },
        { rel: "alternate", hrefLang: "en", href: "https://www.menuun.com/themes?lang=en" },
        { rel: "alternate", hrefLang: "x-default", href: "https://www.menuun.com/themes" },
      ],
    };
  },
  component: ThemesPage,
});

const PRODUCT_CARD_LABELS: Record<string, { ar: string; en: string }> = {
  horizontal: { ar: "بطاقات أفقية", en: "Horizontal cards" },
  editorial: { ar: "عرض تحريري", en: "Editorial layout" },
  vertical: { ar: "بطاقات عمودية", en: "Vertical cards" },
};
function productCardLabel(value: string, lang: "ar" | "en") {
  return PRODUCT_CARD_LABELS[value]?.[lang] ?? value;
}

function ThemesPage() {
  const [qr, setQr] = useState<Record<string, string>>({});
  const { lang } = useLang();
  useEffect(() => {
    trackMarketingEvent({ event: "page_view", page: "themes", lang });
    // Once per mount; language switches are not new visits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <main className="min-h-dvh bg-paper text-ink">
      <MarketingHeader />
      <div className="mx-auto max-w-6xl px-5 py-10 sm:py-16">
        <header className="mb-10 grid gap-5">
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div className="grid gap-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-accent"><Sparkles className="size-4" />{lang === "ar" ? "تصاميم Menuun الخمسة" : "Menuun visual themes"}</div>
              <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">{lang === "ar" ? "اختر شخصية المنيو، لا مجرد لون." : "Choose a menu personality, not just a color."}</h1>
              <p className="max-w-2xl leading-7 text-ink-soft">{lang === "ar" ? "خمسة أنظمة تصميم تستخدم نفس بيانات المطعم، لكن تختلف في الإيقاع، الكثافة، الصور، الحضور البصري وطريقة تقديم الأصناف. جميع الثيمات الحالية متاحة دون بوابة اصطناعية." : "Five design systems use the same restaurant data while differing in rhythm, density, imagery, visual presence, and product presentation. All current themes remain available without an artificial gate."}</p>
            </div>
            <span className="inline-flex items-center gap-2 rounded-full border border-line bg-paper px-3 py-2 text-xs text-muted"><Check className="size-3.5 text-good" />{lang === "ar" ? "Mobile-first · RTL · سريع" : "Mobile-first · RTL · Fast"}</span>
          </div>
        </header>

        <section className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {MENU_THEMES.map((theme, index) => (
            <article key={theme.key} className="group overflow-hidden rounded-3xl border border-line bg-paper shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl">
              <div className={`menu-theme-preview ${theme.preview.className} relative min-h-[220px] overflow-hidden ${theme.key === "essential" ? "[background:#f3ede1] [--preview-bg:linear-gradient(180deg,#f8f5ef,#ece2d0)]" : ""}`}>
                {theme.preview.image ? <img src={theme.preview.image} alt="" loading={index === 0 ? "eager" : "lazy"} decoding="async" fetchPriority={index === 0 ? "high" : "low"} className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105" /> : null}
                <div className="absolute inset-0 bg-gradient-to-b from-black/5 to-black/70" />
                <div className="relative z-10 flex h-full min-h-[220px] flex-col justify-between p-5 text-white"><div className="flex items-center justify-between gap-3"><span className="text-[10px] opacity-80">{String(index + 1).padStart(2, "0")} / {MENU_THEMES.length}</span><span className="rounded-full border border-white/30 bg-black/20 px-2 py-1 text-[10px] font-semibold backdrop-blur">{lang === "ar" ? "متاح" : "Available"}</span></div><strong className="font-display text-3xl font-semibold drop-shadow-md">{lang === "ar" ? theme.name.ar : theme.name.en}</strong></div>
              </div>
              <div className="grid gap-4 p-5">
                <div><h2 className="font-semibold">{lang === "ar" ? theme.name.ar : theme.name.en}</h2><p className="mt-1 text-xs font-medium text-accent">{lang === "ar" ? theme.promise.ar : theme.promise.en}</p><p className="mt-2 text-sm leading-6 text-muted">{lang === "ar" ? theme.description.ar : theme.description.en}</p></div>
                <div className="grid grid-cols-2 gap-2 text-xs"><span className="rounded-xl bg-sand px-3 py-2"><b className="block text-ink">{lang === "ar" ? "تقديم الأصناف" : "Product style"}</b>{productCardLabel(theme.layout.productCard, lang)}</span><span className="rounded-xl bg-sand px-3 py-2"><b className="block text-ink">{lang === "ar" ? "الصور" : "Imagery"}</b>{theme.capabilities.imageFirst ? (lang === "ar" ? "صور أولاً" : "Image-led") : (lang === "ar" ? "مساندة" : "Supporting")}</span></div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Link to="/themes/preview" search={{ theme: theme.key }} className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-line text-sm font-medium">{lang === "ar" ? "معاينة" : "Preview"}<ArrowUpLeft className="size-4" /></Link>
                  <a href={`/m/nafas?theme=${encodeURIComponent(theme.key)}&src=theme-preview`} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-ink text-sm font-medium text-paper">{lang === "ar" ? "فتح كتجربة ضيف" : "Open as guest"}<ArrowUpLeft className="size-4" /></a>
                </div>
                <div className="grid gap-2 rounded-xl border border-line bg-sand/35 p-3">
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold"><span>{lang === "ar" ? "QR لتجربة الضيف" : "Guest-flow QR"}</span><QrCode className="size-4 text-accent" /></div>
                  {qr[theme.key] ? <img src={qr[theme.key]} alt={lang === "ar" ? `رمز QR لمعاينة ${theme.name.ar}` : `QR code for ${theme.name.en} preview`} className="mx-auto size-28 rounded-lg bg-white p-2" /> : <button type="button" className="min-h-11 rounded-lg border border-line bg-paper text-xs font-medium" onClick={() => { void import("qrcode").then((QR) => QR.toDataURL(`${window.location.origin}/m/nafas?theme=${encodeURIComponent(theme.key)}&src=theme-preview`, { width: 420, margin: 2 })).then((data) => setQr((current) => ({ ...current, [theme.key]: data }))); }}>{lang === "ar" ? "إظهار رمز QR" : "Show QR code"}</button>}
                  <p className="text-[11px] leading-5 text-muted">{lang === "ar" ? "يفتح نفس المنيو التجريبية عبر مسار الضيف الحقيقي، وليس نسخة ثابتة." : "Opens the same demo menu through the real guest route, not a static mock."}</p>
                </div>
                <Link to="/login" search={{ mode: "signup", theme: theme.key } as never} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-ink text-sm font-medium text-paper">{lang === "ar" ? `ابدأ بتصميم ${theme.name.ar}` : `Start with ${theme.name.en}`}</Link>
              </div>
            </article>
          ))}
        </section>

        <aside className="mt-8 rounded-2xl border border-line bg-sand/45 p-5 text-sm leading-7 text-ink-soft"><strong className="text-ink">{lang === "ar" ? "ملاحظة" : "Note"}</strong><p>{lang === "ar" ? "التصميم يغيّر تجربة العرض فقط؛ أصنافك وفروعك وأسعارك تبقى كما هي عند التبديل بين التصاميم." : "Themes change presentation only; your items, branches, and prices stay as they are when you switch themes."}</p></aside>
      </div>
      <MarketingFooter />
    </main>
  );
}
