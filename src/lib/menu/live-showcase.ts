import { createServerFn } from "@tanstack/react-start";
import { getSql } from "@/lib/db";
import type { FnResult } from "./types";
import { parseShowcaseSlugs } from "./live-showcase-core";

export { DEFAULT_SHOWCASE_SLUGS, parseShowcaseSlugs } from "./live-showcase-core";

// Live proof on the homepage (audit batch 3, growth item 3): real links
// to published menus a visitor can open exactly as a guest would. Only
// the owner's own demo workspaces are listed — never a client's menu
// without their explicit say-so. The owner controls the list through
// MENUUN_SHOWCASE_SLUGS (comma-separated tenant slugs); the default is
// the owner's currently published demo spaces. Every entry is verified
// at request time (published, active, has available items), so a menu
// that gets unpublished simply drops out of the section.

export type LiveShowcaseMenu = {
  slug: string;
  branchSlug: string;
  nameAr: string;
  nameEn: string;
  themeKey: string;
  productCount: number;
  href: string;
};

export const getLiveMenuShowcase = createServerFn({ method: "GET" }).handler(
  async (): Promise<FnResult<LiveShowcaseMenu[]>> => {
    try {
      const slugs = parseShowcaseSlugs(process.env.MENUUN_SHOWCASE_SLUGS);
      const sql = await getSql();
      const rows = await sql<{
        slug: string;
        branch_slug: string;
        name_ar: string;
        name_en: string;
        theme_key: string;
        product_count: number;
      }>`
        select
          t.slug,
          b.slug as branch_slug,
          t.name_ar,
          t.name_en,
          t.theme_key,
          (select count(*)::int from products p
             where p.tenant_id = t.id and p.is_available = true) as product_count
        from tenants t
        join branches b on b.tenant_id = t.id and b.is_active = true
        where t.slug = any(${slugs})
          and t.is_active = true
          and t.is_published = true
        order by array_position(${slugs}, t.slug), b.created_at
      `;
      const seen = new Set<string>();
      const menus: LiveShowcaseMenu[] = [];
      for (const row of rows) {
        if (seen.has(row.slug) || Number(row.product_count) === 0) continue;
        seen.add(row.slug);
        menus.push({
          slug: String(row.slug),
          branchSlug: String(row.branch_slug),
          nameAr: String(row.name_ar),
          nameEn: String(row.name_en ?? ""),
          themeKey: String(row.theme_key ?? "essential"),
          productCount: Number(row.product_count),
          href: `/m/${row.slug}/${row.branch_slug}`,
        });
      }
      return { ok: true, data: menus.slice(0, 6) };
    } catch (err) {
      console.error("getLiveMenuShowcase failed", err);
      return { ok: false, code: "unavailable", error: "تعذر تحميل المنيوهات الحية" };
    }
  },
);
