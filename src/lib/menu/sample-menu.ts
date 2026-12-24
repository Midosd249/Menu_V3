import { createServerFn } from "@tanstack/react-start";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql, type Sql } from "@/lib/db";
import { newId } from "@/lib/utils";
import type { FnResult, Role } from "./types";

// Sample menu seeded into a brand-new workspace (audit batch 3, growth
// item 2): the activation funnel showed half of new workspaces never add
// a first item, so the owner should be able to preview/publish/QR in the
// first minute, then delete or replace the sample with their real menu.
// Every seeded row is marked is_sample and labelled «مثال» in its name so
// it can never be mistaken for real content, and one action removes it.

export const SAMPLE_MENU: ReadonlyArray<{
  nameAr: string;
  nameEn: string;
  items: ReadonlyArray<{ nameAr: string; nameEn: string; descriptionAr: string; price: number; isFeatured?: boolean }>;
}> = [
  {
    nameAr: "مثال: مشروبات",
    nameEn: "Example: Drinks",
    items: [
      { nameAr: "قهوة مختصة (مثال)", nameEn: "Specialty coffee (example)", descriptionAr: "صنف نموذجي — عدّله أو احذفه واستبدله بمنيوك الحقيقي.", price: 18, isFeatured: true },
      { nameAr: "شاي مغربي (مثال)", nameEn: "Moroccan tea (example)", descriptionAr: "صنف نموذجي — عدّله أو احذفه واستبدله بمنيوك الحقيقي.", price: 12 },
      { nameAr: "عصير برتقال طازج (مثال)", nameEn: "Fresh orange juice (example)", descriptionAr: "صنف نموذجي — عدّله أو احذفه واستبدله بمنيوك الحقيقي.", price: 16 },
    ],
  },
  {
    nameAr: "مثال: أطباق رئيسية",
    nameEn: "Example: Mains",
    items: [
      { nameAr: "طبق اليوم (مثال)", nameEn: "Dish of the day (example)", descriptionAr: "صنف نموذجي — عدّله أو احذفه واستبدله بمنيوك الحقيقي.", price: 45, isFeatured: true },
      { nameAr: "سلطة الموسم (مثال)", nameEn: "Seasonal salad (example)", descriptionAr: "صنف نموذجي — عدّله أو احذفه واستبدله بمنيوك الحقيقي.", price: 28 },
      { nameAr: "ساندويتش الدجاج (مثال)", nameEn: "Chicken sandwich (example)", descriptionAr: "صنف نموذجي — عدّله أو احذفه واستبدله بمنيوك الحقيقي.", price: 32 },
    ],
  },
  {
    nameAr: "مثال: حلويات",
    nameEn: "Example: Desserts",
    items: [
      { nameAr: "كيك التمر (مثال)", nameEn: "Date cake (example)", descriptionAr: "صنف نموذجي — عدّله أو احذفه واستبدله بمنيوك الحقيقي.", price: 22 },
      { nameAr: "تشيز كيك (مثال)", nameEn: "Cheesecake (example)", descriptionAr: "صنف نموذجي — عدّله أو احذفه واستبدله بمنيوك الحقيقي.", price: 26 },
    ],
  },
];

export const SAMPLE_MENU_ITEM_COUNT = SAMPLE_MENU.reduce((sum, c) => sum + c.items.length, 0);

/**
 * Seed the sample menu into a workspace that has no content yet.
 * Idempotent: a workspace with any category or product is left untouched,
 * so re-provisioning or retries can never duplicate or overwrite real
 * items. Best-effort — callers must not fail provisioning if this throws
 * (e.g. before the is_sample migration is applied).
 */
export async function seedSampleMenu(sql: Sql, tenantId: string): Promise<{ seeded: boolean }> {
  const existing = await sql<{ categories: number; products: number }>`
    select
      (select count(*)::int from categories where tenant_id = ${tenantId}) as categories,
      (select count(*)::int from products where tenant_id = ${tenantId}) as products
  `;
  if ((existing[0]?.categories ?? 0) > 0 || (existing[0]?.products ?? 0) > 0) {
    return { seeded: false };
  }
  let categoryOrder = 0;
  for (const category of SAMPLE_MENU) {
    const categoryId = newId();
    await sql`
      insert into categories (id, tenant_id, sort_order, name_ar, name_en, is_active, is_sample)
      values (${categoryId}, ${tenantId}, ${categoryOrder}, ${category.nameAr}, ${category.nameEn}, true, true)
    `;
    categoryOrder += 1;
    let productOrder = 0;
    for (const item of category.items) {
      await sql`
        insert into products (
          id, tenant_id, category_id, sort_order, name_ar, name_en,
          description_ar, price, currency, is_available, is_featured, is_sample
        ) values (
          ${newId()}, ${tenantId}, ${categoryId}, ${productOrder}, ${item.nameAr}, ${item.nameEn},
          ${item.descriptionAr}, ${item.price}, 'SAR', true, ${item.isFeatured === true}, true
        )
      `;
      productOrder += 1;
    }
  }
  return { seeded: true };
}

/**
 * Delete only the sample rows of the caller's own workspace. Real items
 * are never touched: the WHERE clause is is_sample = true, tenant-scoped
 * to the authenticated member's workspace.
 */
export const deleteSampleMenu = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<FnResult<{ deletedProducts: number; deletedCategories: number }>> => {
    try {
      const sql = await getSql();
      const members = await sql<{ tenant_id: string; role: Role }>`
        select tenant_id, role from tenant_members
        where user_id = ${context.userId} and is_active = true
        order by created_at
        limit 1
      `;
      const member = members[0];
      if (!member) return { ok: false, code: "not_found", error: "لا توجد مساحة عمل مرتبطة بحسابك" };
      if (member.role !== "owner" && member.role !== "admin" && member.role !== "editor") {
        return { ok: false, code: "forbidden", error: "ليست لديك صلاحية" };
      }
      const deletedProducts = await sql<{ id: string }>`
        delete from products where tenant_id = ${member.tenant_id} and is_sample = true returning id
      `;
      const deletedCategories = await sql<{ id: string }>`
        delete from categories where tenant_id = ${member.tenant_id} and is_sample = true returning id
      `;
      return {
        ok: true,
        data: { deletedProducts: deletedProducts.length, deletedCategories: deletedCategories.length },
      };
    } catch (err) {
      console.error("deleteSampleMenu failed", err);
      return { ok: false, code: "unavailable", error: "تعذر حذف المنيو النموذجي. حاول مرة أخرى." };
    }
  });
