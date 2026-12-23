import { createFileRoute, notFound } from "@tanstack/react-router";
import { MenuLoader, createThemeBootstrapScript } from "./m.$slug";
import { getPublicMenu } from "@/lib/menu/public";
import { getNotFoundMenuSeo, getPublicMenuSeo, resolvePublicMenuLocale } from "@/lib/menu/seo";
import { normalizeThemeKey } from "@/lib/theme";
import type { Lang, PublicMenu } from "@/lib/menu/types";
import type { ThemeKey } from "@/lib/theme";
import { getThemeStylesheets } from "@/lib/theme/runtime-styles";
import { z } from "zod";
import { resolvePublicTableQrContext } from "@/lib/menu/table-qr-public";

type BranchMenuRouteData = { menu: PublicMenu; locale: Lang; localeAvailable: boolean; previewTheme?: ThemeKey; tableLabel?: string };
const branchMenuSearchSchema = z.object({ lang: z.enum(["ar", "en"]).optional(), theme: z.string().max(40).optional(), table: z.string().min(16).max(128).optional() });

export const Route = createFileRoute("/m/$slug/$branch")({
  staleTime: 0,
  headers: (context: { loaderData?: unknown }) => {
    const routeData = context.loaderData as { ok?: boolean; data?: BranchMenuRouteData } | undefined;
    const tableLabel = routeData?.ok ? routeData.data?.tableLabel : undefined;
    return { "Cache-Control": tableLabel ? "private, no-store" : "public, max-age=0, s-maxage=15, stale-while-revalidate=30", "Referrer-Policy": "no-referrer" };
  },
  validateSearch: branchMenuSearchSchema,
  loaderDeps: ({ search }) => ({ lang: search.lang, theme: search.theme, table: search.table }),
  loader: async ({ params, deps }) => {
    let tableLabel: string | undefined;
    if (deps.table) {
      const tableContext = await resolvePublicTableQrContext({ data: { slug: params.slug, token: deps.table, branchSlug: params.branch } });
      if (!tableContext) throw notFound();
      tableLabel = tableContext.tableLabel;
    }
    const result = await getPublicMenu({ data: { slug: params.slug, branch: params.branch } });
    if (!result.ok) {
      if (result.code === "not_found") throw notFound();
      return result;
    }
    const requestedLocale = deps.lang ?? "ar";
    const locale = resolvePublicMenuLocale(result.data, requestedLocale);
    const previewTheme = deps.theme ? normalizeThemeKey(deps.theme) ?? undefined : undefined;
    return { ok: true as const, data: { menu: result.data, locale, localeAvailable: locale === requestedLocale, previewTheme, ...(tableLabel ? { tableLabel } : {}) } };
  },
  head: ({ loaderData, params }) => {
    const pathname = `/m/${encodeURIComponent(params.slug)}/${encodeURIComponent(params.branch)}`;
    if (loaderData?.ok) {
      const { menu, locale, localeAvailable, previewTheme } = loaderData.data as BranchMenuRouteData;
      const seo = getPublicMenuSeo(menu, pathname, locale);
      const activeTheme = previewTheme ?? menu.tenant.themeKey;
      return { meta: [
        { title: seo.title },
        { name: "description", content: seo.description },
        { name: "robots", content: previewTheme ? "noindex, nofollow" : localeAvailable ? "index, follow" : "noindex, follow" },
        { property: "og:type", content: "website" },
        { property: "og:site_name", content: seo.siteName },
        { property: "og:title", content: seo.title },
        { property: "og:description", content: seo.description },
        { property: "og:url", content: seo.canonical },
        { property: "og:locale", content: locale === "ar" ? "ar_SA" : "en_US" },
        { name: "twitter:card", content: "summary_large_image" },
        ...(seo.image ? [{ property: "og:image", content: seo.image }, { name: "twitter:image", content: seo.image }] : []),
      ], links: [{ rel: "canonical", href: seo.canonical }, ...seo.alternates.map((alternate) => ({ rel: "alternate", hrefLang: alternate.hreflang, href: alternate.href })), ...getThemeStylesheets(activeTheme).map((href) => ({ rel: "stylesheet" as const, href }))], scripts: [{ children: createThemeBootstrapScript(activeTheme, Boolean(previewTheme)) }, { type: "application/ld+json", children: JSON.stringify(seo.schema) }] };
    }
    const fallback = getNotFoundMenuSeo(pathname);
    return { meta: [{ title: "المنيو غير موجود" }, { name: "robots", content: fallback.robots }], links: [{ rel: "canonical", href: fallback.canonical }] };
  },
  component: BranchMenuPage,
});

function BranchMenuPage() {
  const { slug, branch } = Route.useParams();
  const { lang, theme } = Route.useSearch();
  const loaderData = Route.useLoaderData();
  const menuData = loaderData?.ok ? loaderData.data as BranchMenuRouteData : undefined;
  return <MenuLoader slug={slug} branch={branch} locale={menuData?.locale ?? lang ?? "ar"} initialMenu={menuData?.menu} previewTheme={menuData?.previewTheme ?? (theme ? normalizeThemeKey(theme) ?? undefined : undefined)} tableLabel={menuData?.tableLabel} />;
}
