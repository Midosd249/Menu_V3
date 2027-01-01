import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";
import { getSubscription } from "@/lib/menu/subscriptions";
import { invalidatePublicMenuCache } from "@/lib/menu/public";
import { normalizeThemeKey } from "./registry";
import type { ThemeKey } from "./types";
import type { FnResult } from "@/lib/menu/types";

const themeSchema = z.string().trim().min(1).max(40);

export const saveTenantTheme = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ tenantId: z.string().min(1).max(100), themeKey: themeSchema }))
  .handler(async ({ context, data }): Promise<FnResult<{ themeKey: ThemeKey }>> => {
    const themeKey = normalizeThemeKey(data.themeKey);
    if (!themeKey) return { ok: false, code: "invalid", error: "القالب غير صالح" };
    try {
      const sql = await getSql();
      const resolved = await (await import("@/lib/auth/authorization.server")).resolveMemberRow(sql, context.userId);
      const member = resolved && resolved.tenant_id === data.tenantId && (resolved.role === "owner" || resolved.role === "admin" || resolved.role === "support_edit") ? resolved : null;
      if (!member) return { ok: false, code: "forbidden", error: "ليست لديك صلاحية تغيير التصميم" };

      const subscription = await getSubscription(sql, member.tenant_id);
      if (subscription && !["trialing", "active"].includes(subscription.status)) {
        return { ok: false, code: "forbidden", error: "اشتراكك غير نشط حالياً. لا يمكن نشر التصميم." };
      }

      const rows = await sql<{ theme_key: string; slug: string }>`
        update tenants
        set theme_key = ${themeKey},
            public_content_version = public_content_version + 1,
            updated_at = now()
        where id = ${member.tenant_id}
        returning theme_key, slug
      `;
      const saved = normalizeThemeKey(rows[0]?.theme_key);
      const slug = rows[0]?.slug;
      if (!saved || !slug) return { ok: false, code: "unavailable", error: "تعذر تأكيد حفظ القالب" };
      invalidatePublicMenuCache(slug);
      return { ok: true, data: { themeKey: saved } };
    } catch (err) {
      console.error("saveTenantTheme failed", err);
      return { ok: false, code: "unavailable", error: "تعذر حفظ القالب حالياً" };
    }
  });
