import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, Copy, ExternalLink, QrCode } from "lucide-react";
import { MenuThemeController } from "@/components/menu-theme-controller";
import { ThemeRenderer } from "@/components/theme-renderer";
import { ErrorState, LoadingState } from "@/components/state-panel";
import { getOwnerPreviewMenu } from "@/lib/menu/owner";
import { useStudio } from "@/lib/menu/studio";
import { useLang } from "@/lib/lang";
import { isThemeKey, type ThemeKey } from "@/lib/theme";
import type { PublicMenu } from "@/lib/menu/types";

export const Route = createFileRoute("/studio/preview")({ component: PreviewPage });

function readPreviewTheme(): ThemeKey | undefined {
  if (typeof window === "undefined") return undefined;
  const value = new URLSearchParams(window.location.search).get("theme")?.toLowerCase();
  return isThemeKey(value) ? value : undefined;
}

function PreviewPage() {
  const { lang } = useLang();
  const { snapshot } = useStudio();
  const [copied, setCopied] = useState(false);
  const [previewTheme, setPreviewTheme] = useState<ThemeKey | undefined>(() => readPreviewTheme());
  const [state, setState] = useState<{ status: "loading" } | { status: "error"; message: string } | { status: "ok"; menu: PublicMenu }>({ status: "loading" });
  useEffect(() => {
    setPreviewTheme(readPreviewTheme());
    getOwnerPreviewMenu({ data: {} }).then((result) => {
      if (!result.ok) setState({ status: "error", message: result.error }); else setState({ status: "ok", menu: result.data });
    }).catch((err: unknown) => setState({ status: "error", message: err instanceof Error ? err.message : "تعذر تحميل المعاينة" }));
  }, []);
  if (state.status === "loading") return <LoadingState />;
  if (state.status === "error") return <ErrorState message={state.message} />;
  const activeTheme = previewTheme ?? state.menu.tenant.themeKey;
  const previewMenu = activeTheme === state.menu.tenant.themeKey ? state.menu : { ...state.menu, tenant: { ...state.menu.tenant, themeKey: activeTheme } };
  const tenant = snapshot.tenant;
  const publicHref = `/m/${tenant.slug}${snapshot.branches[0] ? `/${snapshot.branches[0].slug}` : ""}`;
  const isAr = lang === "ar";
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${publicHref}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch { setCopied(false); }
  }
  return <>
    {/* Batch B: المعاينة is the owner's share center — live menu, link, QR and publish state in one place. */}
    <div className="mx-auto mb-4 grid max-w-5xl gap-3 rounded-2xl border border-line bg-paper p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-xl font-semibold">{isAr ? "معاينة ومشاركة منيوك" : "Preview & share your menu"}</h1>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${tenant.isPublished ? "bg-good/10 text-good" : "bg-sand text-muted"}`}>{tenant.isPublished ? (isAr ? "منشور — يراه الضيوف" : "Published — guests can see it") : (isAr ? "مسودة — لا يراها الضيوف بعد" : "Draft — guests cannot see it yet")}</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {tenant.isPublished ? <a href={publicHref} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-ink px-4 text-sm font-medium text-paper"><ExternalLink className="size-4" aria-hidden="true" />{isAr ? "فتح المنيو الحي" : "Open live menu"}</a> : <Link to="/studio/settings" hash="publishing" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-ink px-4 text-sm font-medium text-paper">{isAr ? "انشر منيوك" : "Publish your menu"}</Link>}
        <button type="button" onClick={() => void copyLink()} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line px-4 text-sm font-medium text-ink-soft hover:bg-sand">{copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}{copied ? (isAr ? "تم نسخ الرابط" : "Link copied") : (isAr ? "نسخ الرابط" : "Copy link")}</button>
        <Link to="/studio/qr" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line px-4 text-sm font-medium text-ink-soft hover:bg-sand"><QrCode className="size-4" aria-hidden="true" />{isAr ? "رمز QR والمشاركة" : "QR & sharing"}</Link>
      </div>
    </div>
    <MenuThemeController theme={activeTheme} preview /><ThemeRenderer menu={previewMenu} preview />
  </>;
}
