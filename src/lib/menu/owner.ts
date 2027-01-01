import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";
import { indexOrder, moveByDirection, type OrderDirection } from "./reorder";
import { getSql, type Sql } from "@/lib/db";
import { newId, slugify } from "@/lib/utils";
import { computeHealth } from "./health";
import { MAX_FEATURED_ITEMS } from "./presentation";
import { orderPublicMenuContent } from "./public-order";
import { mapBranch, mapCategory, mapHour, mapProduct, mapTenant } from "./map";
import type {
  FnResult,
  ImportRow,
  ProductOffer,
  OwnerAnalytics,
  Role,
  StudioSnapshot,
} from "./types";

const slugSchema = z
  .string()
  .min(1)
  .max(63)
  .regex(/^[a-z0-9][a-z0-9-]*$/);

type MemberRow = { tenant_id: string; user_id: string; role: Role; support?: { grantId: string; mode: "view" | "edit"; expiresAt: string } };

async function membershipOf(
  sql: Sql,
  userId: string,
  tenantId?: string,
): Promise<MemberRow | null> {
  // Central resolution: an explicit support session resolves to the granted
  // tenant with a trimmed synthetic role, or fails closed — never to the
  // platform admin's own oldest membership.
  const { getMembership } = await import("@/lib/auth/authorization.server");
  const member = await getMembership(sql, userId, tenantId);
  if (!member) return null;
  return { tenant_id: member.tenantId, user_id: member.userId, role: member.role, support: member.support };
}

async function auditSupport(sql: Sql, member: MemberRow, userId: string, label: string): Promise<void> {
  if (!member.support) return;
  const { auditSupportAction } = await import("./support.server");
  await auditSupportAction(sql, { grantId: member.support.grantId, tenantId: member.tenant_id }, userId, label);
}

function canWriteMenu(role: Role) {
  return role === "owner" || role === "admin" || role === "editor" || role === "support_edit";
}
function canWriteSettings(role: Role) {
  return role === "owner" || role === "admin" || role === "support_edit";
}

/* ------------------------------------------------------------------ */
/* «اختياراتنا» (featured): one explicit limit + independent rank.     */
/* featured_rank may be absent until its migration is applied, so     */
/* every rank read/write degrades safely (42703 = undefined_column,   */
/* the same lesson as product_offers) instead of breaking Studio.     */
/* ------------------------------------------------------------------ */

export const FEATURED_LIMIT_ERROR =
  "وصلت لحد اختياراتنا (6 أصناف) — أزل صنفاً من قسم اختياراتنا أولاً";

function isMissingFeaturedRank(error: unknown): boolean {
  return (error as { code?: string })?.code === "42703";
}

/**
 * Checked before any rank write: a 42703 inside a transaction would abort
 * it, so catching alone is not safe degradation there.
 */
async function hasFeaturedRank(sql: Sql): Promise<boolean> {
  const rows = await sql`
    select 1 as present from pg_attribute
    where attrelid = 'products'::regclass and attname = 'featured_rank' and not attisdropped
    limit 1
  `;
  return rows.length > 0;
}

/** Serialize featured changes per tenant so the limit cannot race past 6. */
async function lockTenant(sql: Sql, tenantId: string): Promise<void> {
  await sql`select id from tenants where id = ${tenantId} for update`;
}

async function featuredCount(sql: Sql, tenantId: string, excludeId?: string): Promise<number> {
  const rows = await sql<{ count: number }>`
    select count(*)::int as count from products
    where tenant_id = ${tenantId} and is_featured = true
      and (${excludeId ?? null}::text is null or id <> ${excludeId ?? null})
  `;
  return rows[0]?.count ?? 0;
}

async function isCurrentlyFeatured(sql: Sql, tenantId: string, productId: string): Promise<boolean> {
  const rows = await sql<{ is_featured: boolean }>`
    select is_featured from products where id = ${productId} and tenant_id = ${tenantId} limit 1
  `;
  return Boolean(rows[0]?.is_featured);
}

/**
 * Give every featured item a rank, preserving the order guests see today
 * for unranked legacy rows (category, then product, then creation), and
 * return the next free rank. Returns null when the column is absent.
 */
async function ensureFeaturedRanks(sql: Sql, tenantId: string, excludeId?: string): Promise<number | null> {
  if (!(await hasFeaturedRank(sql))) return null;
  try {
    const rows = await sql<{ id: string; featured_rank: number | null }>`
      select p.id, p.featured_rank
      from products p
      left join categories c on c.id = p.category_id and c.tenant_id = p.tenant_id
      where p.tenant_id = ${tenantId} and p.is_featured = true
        and (${excludeId ?? null}::text is null or p.id <> ${excludeId ?? null})
      order by p.featured_rank nulls last, c.sort_order nulls last, p.sort_order, p.created_at, p.id
    `;
    let next = 0;
    for (const row of rows) {
      next += 1;
      if (row.featured_rank !== next) {
        await sql`update products set featured_rank = ${next} where id = ${row.id} and tenant_id = ${tenantId}`;
      }
    }
    return next + 1;
  } catch (error) {
    if (isMissingFeaturedRank(error)) return null;
    throw error;
  }
}

/**
 * Rank a newly featured item last, backfilling legacy rows in today's
 * guest order first. No-op when the migration has not been applied yet.
 */
async function appendFeaturedRank(sql: Sql, tenantId: string, productId: string): Promise<void> {
  const next = await ensureFeaturedRanks(sql, tenantId, productId);
  if (next == null) return;
  try {
    await sql`update products set featured_rank = ${next} where id = ${productId} and tenant_id = ${tenantId}`;
  } catch (error) {
    if (!isMissingFeaturedRank(error)) throw error;
  }
}

async function clearFeaturedRank(sql: Sql, tenantId: string, productId: string): Promise<void> {
  if (!(await hasFeaturedRank(sql))) return;
  try {
    await sql`update products set featured_rank = null where id = ${productId} and tenant_id = ${tenantId}`;
  } catch (error) {
    if (!isMissingFeaturedRank(error)) throw error;
  }
}

async function loadSnapshot(sql: Sql, tenantId: string, role: Role): Promise<StudioSnapshot> {
  const [tenantRows, branchRows, catRows, prodRows, memberRows, offerRows] = await Promise.all([
    sql`select * from tenants where id = ${tenantId} limit 1`,
    sql`select * from branches where tenant_id = ${tenantId} order by created_at`,
    sql`select * from categories where tenant_id = ${tenantId} order by sort_order, created_at`,
    sql`select * from products where tenant_id = ${tenantId} order by sort_order, created_at`,
    sql`select user_id, role from tenant_members where tenant_id = ${tenantId} and is_active = true`,
    // Latest offer per product, so the items list can show price/offer state
    // without opening every editor. Tenant-scoped like every snapshot query.
    // Degrade to no offers instead of failing the whole Studio snapshot if
    // the table is ever absent (42P01 = undefined_table).
    sql`select id, tenant_id, product_id, offer_type, value, label_ar, label_en, starts_at, ends_at, is_active from product_offers where tenant_id = ${tenantId} order by created_at desc`.catch(
      (error: unknown) => {
        if ((error as { code?: string })?.code === "42P01") return [];
        throw error;
      },
    ),
  ]);
  const tenant = mapTenant(tenantRows[0] as Record<string, unknown>);
  const branches = branchRows.map((r) => mapBranch(r as Record<string, unknown>));
  const categories = catRows.map((r) => mapCategory(r as Record<string, unknown>));
  const products = prodRows.map((r) => mapProduct(r as Record<string, unknown>));
  const productOffers: Record<string, ProductOffer> = {};
  for (const row of offerRows as Array<Record<string, unknown>>) {
    const productId = String(row.product_id);
    if (productOffers[productId]) continue;
    productOffers[productId] = {
      id: String(row.id),
      tenantId: String(row.tenant_id),
      productId,
      offerType: row.offer_type as ProductOffer["offerType"],
      value: row.value == null ? null : Number(row.value),
      labelAr: String(row.label_ar ?? ""),
      labelEn: String(row.label_en ?? ""),
      startsAt: row.starts_at ? new Date(String(row.starts_at)).toISOString() : null,
      endsAt: row.ends_at ? new Date(String(row.ends_at)).toISOString() : null,
      isActive: Boolean(row.is_active),
    };
  }
  return {
    tenant,
    role,
    branches,
    categories,
    products,
    productOffers,
    members: memberRows.map((r) => ({
      userId: String(r.user_id),
      role: r.role as Role,
    })),
    health: computeHealth({ tenant, branches, categories, products }),
  };
}

export const getMyStudio = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(z.object({ tenantId: z.string().min(1).max(80).optional() }).default({}))
  .handler(async ({ context, data }): Promise<FnResult<StudioSnapshot | { tenant: null }>> => {
    try {
      const sql = await getSql();
      const member = await membershipOf(sql, context.userId, data.tenantId);
      if (data.tenantId && !member) return { ok: false, code: "forbidden", error: "ليس لديك عضوية نشطة في هذا النشاط" };
      if (!member) return { ok: true, data: { tenant: null } };
      const snapshot = await loadSnapshot(sql, member.tenant_id, member.role);
      return { ok: true, data: snapshot };
    } catch (err) {
      console.error("getMyStudio failed", err);
      return { ok: false, code: "unavailable", error: "تعذر تحميل الاستوديو" };
    }
  });

export const createRestaurant = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    z.object({
      nameAr: z.string().trim().min(2).max(80),
      nameEn: z.string().trim().max(80).optional(),
      slug: z.string().trim().max(63).optional(),
      city: z.string().trim().max(80).optional(),
      branchNameAr: z.string().trim().min(2).max(80),
      branchNameEn: z.string().trim().max(80).optional(),
      addressAr: z.string().trim().max(200).optional(),
      whatsapp: z.string().trim().max(30).optional(),
    }),
  )
  .handler(async ({ context, data }): Promise<FnResult<StudioSnapshot>> => {
    try {
      const sql = await getSql();
      const existing = await membershipOf(sql, context.userId);
      if (existing?.support) return { ok: false, code: "forbidden", error: "وضع دعم Menuun لا ينشئ مطاعم" };
      if (existing) {
        const snapshot = await loadSnapshot(sql, existing.tenant_id, existing.role);
        return { ok: true, data: snapshot };
      }
      let slug = slugify(data.slug || data.nameEn || data.nameAr);
      const clash = await sql`select id from tenants where slug = ${slug} limit 1`;
      if (clash[0]) slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
      if (!slugSchema.safeParse(slug).success) slug = `r-${Date.now().toString(36)}`;

      const tenantId = newId();
      const branchId = newId();
      await sql`
        insert into tenants (
          id, owner_user_id, slug, name_ar, name_en, city, whatsapp, is_published, is_active
        ) values (
          ${tenantId}, ${context.userId}, ${slug}, ${data.nameAr}, ${data.nameEn ?? ""},
          ${data.city ?? ""}, ${data.whatsapp ?? ""}, false, true
        )
      `;
      await sql`
        insert into tenant_members (tenant_id, user_id, role)
        values (${tenantId}, ${context.userId}, 'owner')
      `;
      const branchSlug = slugify(data.branchNameEn || data.branchNameAr) || "main";
      await sql`
        insert into branches (id, tenant_id, slug, name_ar, name_en, address_ar, is_active)
        values (
          ${branchId}, ${tenantId}, ${branchSlug}, ${data.branchNameAr},
          ${data.branchNameEn ?? ""}, ${data.addressAr ?? ""}, true
        )
      `;
      const hours = [0, 1, 2, 3, 4, 5, 6];
      for (const day of hours) {
        const closed = day === 5;
        await sql`
          insert into branch_hours (branch_id, weekday, opens_at, closes_at, is_closed)
          values (
            ${branchId},
            ${day},
            ${closed ? "13:00" : "07:00"},
            ${"00:00"},
            ${false}
          )
        `;
      }
      const snapshot = await loadSnapshot(sql, tenantId, "owner");
      return { ok: true, data: snapshot };
    } catch (err) {
      console.error("createRestaurant failed", err);
      return { ok: false, code: "unavailable", error: "تعذر إنشاء المطعم" };
    }
  });

export const updateTenant = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    z.object({
      nameAr: z.string().trim().min(2).max(80).optional(),
      nameEn: z.string().trim().max(80).optional(),
      taglineAr: z.string().trim().max(160).optional(),
      taglineEn: z.string().trim().max(160).optional(),
      logoUrl: z.string().trim().max(450_000).optional(),
      coverUrl: z.string().trim().max(450_000).optional(),
      instagramUrl: z.string().trim().max(200).optional(),
      websiteUrl: z.string().trim().max(300).optional(),
      snapchatUrl: z.string().trim().max(200).optional(),
      facebookUrl: z.string().trim().max(200).optional(),
      tiktokUrl: z.string().trim().max(200).optional(),
      vatRegistrationNumber: z.string().trim().max(40).optional(),
      whatsapp: z.string().trim().max(30).optional(),
      whatsappTemplate: z.string().trim().max(240).optional(),
      primaryColor: z.string().trim().max(20).optional(),
      accentColor: z.string().trim().max(20).optional(),
      city: z.string().trim().max(80).optional(),
      isPublished: z.boolean().optional(),
    }),
  )
  .handler(async ({ context, data }): Promise<FnResult<StudioSnapshot>> => {
    try {
      const sql = await getSql();
      const member = await membershipOf(sql, context.userId);
      if (!member) return { ok: false, code: "not_found", error: "لا يوجد مطعم" };
      if (!canWriteSettings(member.role)) return { ok: false, code: "forbidden", error: "ليست لديك صلاحية" };

      if (data.isPublished === true) {
        const [categoryRows, availableProductRows] = await Promise.all([
          sql<{ count: number }>`select count(*)::int as count from categories where tenant_id = ${member.tenant_id}`,
          sql<{ count: number }>`select count(*)::int as count from products where tenant_id = ${member.tenant_id} and is_available = true`,
        ]);
        const categoryCount = Number(categoryRows[0]?.count ?? 0);
        const availableProductCount = Number(availableProductRows[0]?.count ?? 0);
        if (categoryCount < 1 || availableProductCount < 1) {
          return {
            ok: false,
            code: "conflict",
            error: "لا يمكن نشر المنيو قبل إضافة تصنيف واحد ومنتج متاح على الأقل. / Publish requires at least one category and one available product.",
          };
        }
      }

      await sql`
        update tenants set
          name_ar = coalesce(${data.nameAr ?? null}, name_ar),
          name_en = coalesce(${data.nameEn ?? null}, name_en),
          tagline_ar = coalesce(${data.taglineAr ?? null}, tagline_ar),
          tagline_en = coalesce(${data.taglineEn ?? null}, tagline_en),
          logo_url = coalesce(${data.logoUrl ?? null}, logo_url),
          cover_url = coalesce(${data.coverUrl ?? null}, cover_url),
          instagram_url = coalesce(${data.instagramUrl ?? null}, instagram_url),
          website_url = coalesce(${data.websiteUrl ?? null}, website_url),
          snapchat_url = coalesce(${data.snapchatUrl ?? null}, snapchat_url),
          facebook_url = coalesce(${data.facebookUrl ?? null}, facebook_url),
          tiktok_url = coalesce(${data.tiktokUrl ?? null}, tiktok_url),
          vat_registration_number = coalesce(${data.vatRegistrationNumber ?? null}, vat_registration_number),
          whatsapp = coalesce(${data.whatsapp ?? null}, whatsapp),
          whatsapp_template = coalesce(${data.whatsappTemplate ?? null}, whatsapp_template),
          primary_color = coalesce(${data.primaryColor ?? null}, primary_color),
          accent_color = coalesce(${data.accentColor ?? null}, accent_color),
          city = coalesce(${data.city ?? null}, city),
          is_published = coalesce(${data.isPublished ?? null}, is_published),
          updated_at = now()
        where id = ${member.tenant_id}
      `;
      await auditSupport(sql, member, context.userId, data.isPublished===true?"نشر المنيو":data.isPublished===false?"ألغى نشر المنيو":"عدّل إعدادات المطعم");
      return { ok: true, data: await loadSnapshot(sql, member.tenant_id, member.role) };
    } catch (err) {
      console.error("updateTenant failed", err);
      return { ok: false, code: "unavailable", error: "تعذر حفظ الهوية" };
    }
  });

export const saveCategory = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    z.object({
      id: z.string().optional(),
      nameAr: z.string().trim().min(1).max(80),
      nameEn: z.string().trim().max(80).optional(),
      sortOrder: z.number().int().optional(),
      isActive: z.boolean().optional(),
    }),
  )
  .handler(async ({ context, data }): Promise<FnResult<StudioSnapshot>> => {
    try {
      const sql = await getSql();
      const member = await membershipOf(sql, context.userId);
      if (!member) return { ok: false, code: "not_found", error: "لا يوجد مطعم" };
      if (!canWriteMenu(member.role)) return { ok: false, code: "forbidden", error: "ليست لديك صلاحية" };
      if (data.id) {
        await sql`
          update categories set
            name_ar = ${data.nameAr},
            name_en = ${data.nameEn ?? ""},
            sort_order = coalesce(${data.sortOrder ?? null}, sort_order),
            is_active = coalesce(${data.isActive ?? null}, is_active)
          where id = ${data.id} and tenant_id = ${member.tenant_id}
        `;
      } else {
        const max = await sql<{ m: number }>`select coalesce(max(sort_order), 0) as m from categories where tenant_id = ${member.tenant_id}`;
        await sql`
          insert into categories (id, tenant_id, sort_order, name_ar, name_en, is_active)
          values (
            ${newId()}, ${member.tenant_id}, ${data.sortOrder ?? (max[0]?.m ?? 0) + 10},
            ${data.nameAr}, ${data.nameEn ?? ""}, ${data.isActive ?? true}
          )
        `;
      }
      await auditSupport(sql, member, context.userId, `حفظ تصنيف «${data.nameAr}»`);
      return { ok: true, data: await loadSnapshot(sql, member.tenant_id, member.role) };
    } catch (err) {
      console.error("saveCategory failed", err);
      return { ok: false, code: "unavailable", error: "تعذر حفظ التصنيف" };
    }
  });

export const deleteCategory = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ context, data }): Promise<FnResult<StudioSnapshot>> => {
    try {
      const sql = await getSql();
      const member = await membershipOf(sql, context.userId);
      if (!member) return { ok: false, code: "not_found", error: "لا يوجد مطعم" };
      if (!canWriteMenu(member.role)) return { ok: false, code: "forbidden", error: "ليست لديك صلاحية" };
      await sql`update products set category_id = null where category_id = ${data.id} and tenant_id = ${member.tenant_id}`;
      await sql`delete from categories where id = ${data.id} and tenant_id = ${member.tenant_id}`;
      await auditSupport(sql, member, context.userId, "حذف تصنيف");
      return { ok: true, data: await loadSnapshot(sql, member.tenant_id, member.role) };
    } catch (err) {
      console.error("deleteCategory failed", err);
      return { ok: false, code: "unavailable", error: "تعذر حذف التصنيف" };
    }
  });

export const saveProduct = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    z.object({
      id: z.string().optional(),
      categoryId: z.string().nullable().optional(),
      nameAr: z.string().trim().min(1).max(120),
      nameEn: z.string().trim().max(120).optional(),
      descriptionAr: z.string().trim().max(600).optional(),
      descriptionEn: z.string().trim().max(600).optional(),
      price: z.number().min(0).max(100000),
      imageUrl: z.string().trim().max(450_000).optional(),
      calories: z.number().int().min(0).max(10000).nullable().optional(),
      sodiumMg: z.number().min(0).max(100000).nullable().optional(),
      caffeineMg: z.number().min(0).max(100000).nullable().optional(),
      caffeineBasis: z.enum(["per_100ml", "per_cup"]).nullable().optional(),
      isAvailable: z.boolean().optional(),
      isFeatured: z.boolean().optional(),
      allergens: z.string().trim().max(200).optional(),
      tags: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
      sortOrder: z.number().int().optional(),
    }),
  )
  .handler(async ({ context, data }): Promise<FnResult<StudioSnapshot>> => {
    try {
      const sql = await getSql();
      const member = await membershipOf(sql, context.userId);
      if (!member) return { ok: false, code: "not_found", error: "لا يوجد مطعم" };
      if (!canWriteMenu(member.role)) return { ok: false, code: "forbidden", error: "ليست لديك صلاحية" };
      return await sql.transaction(async (tx): Promise<FnResult<StudioSnapshot>> => {
        await lockTenant(tx, member.tenant_id);
        if (data.categoryId) {
          const cat = await tx`select id from categories where id = ${data.categoryId} and tenant_id = ${member.tenant_id} limit 1`;
          if (!cat[0]) return { ok: false, code: "invalid", error: "تصنيف غير صالح" };
        }
        const wasFeatured = data.id ? await isCurrentlyFeatured(tx, member.tenant_id, data.id) : false;
        // Explicit limit: featuring a new item past 6 is rejected, never
        // silently dropped. Editing an already-featured item stays allowed
        // even for legacy tenants above the limit.
        if (data.isFeatured === true && !wasFeatured) {
          if ((await featuredCount(tx, member.tenant_id, data.id)) >= MAX_FEATURED_ITEMS) {
            return { ok: false, code: "invalid", error: FEATURED_LIMIT_ERROR };
          }
        }
        let productId = data.id;
        if (data.id) {
          await tx`
            update products set
              category_id = ${data.categoryId ?? null},
              name_ar = ${data.nameAr},
              name_en = ${data.nameEn ?? ""},
              description_ar = ${data.descriptionAr ?? ""},
              description_en = ${data.descriptionEn ?? ""},
              price = ${data.price},
              image_url = ${data.imageUrl ?? ""},
              calories = ${data.calories ?? null},
              sodium_mg = ${data.sodiumMg ?? null},
              caffeine_mg = ${data.caffeineMg ?? null},
              caffeine_basis = ${data.caffeineBasis ?? null},
              is_available = coalesce(${data.isAvailable ?? null}, is_available),
              is_featured = coalesce(${data.isFeatured ?? null}, is_featured),
              allergens = ${data.allergens ?? ""},
              tags = ${data.tags ?? []}::text[],
              sort_order = coalesce(${data.sortOrder ?? null}, sort_order),
              updated_at = now()
            where id = ${data.id} and tenant_id = ${member.tenant_id}
          `;
        } else {
          productId = newId();
          const max = await tx<{ m: number }>`select coalesce(max(sort_order), 0) as m from products where tenant_id = ${member.tenant_id}`;
          await tx`
            insert into products (
              id, tenant_id, category_id, sort_order, name_ar, name_en, description_ar, description_en,
              price, image_url, calories, sodium_mg, caffeine_mg, caffeine_basis, is_available, is_featured, allergens, tags
            ) values (
              ${productId}, ${member.tenant_id}, ${data.categoryId ?? null},
              ${data.sortOrder ?? (max[0]?.m ?? 0) + 10},
              ${data.nameAr}, ${data.nameEn ?? ""}, ${data.descriptionAr ?? ""}, ${data.descriptionEn ?? ""},
              ${data.price}, ${data.imageUrl ?? ""}, ${data.calories ?? null}, ${data.sodiumMg ?? null}, ${data.caffeineMg ?? null}, ${data.caffeineBasis ?? null},
              ${data.isAvailable ?? true}, ${data.isFeatured ?? false}, ${data.allergens ?? ""}, ${data.tags ?? []}::text[]
            )
          `;
        }
        if (productId && data.isFeatured === true && !wasFeatured) {
          await appendFeaturedRank(tx, member.tenant_id, productId);
        } else if (productId && data.isFeatured === false && wasFeatured) {
          await clearFeaturedRank(tx, member.tenant_id, productId);
        }
        await auditSupport(tx, member, context.userId, `حفظ صنف «${data.nameAr}» بسعر ${data.price}`);
        return { ok: true, data: await loadSnapshot(tx, member.tenant_id, member.role) };
      });
    } catch (err) {
      console.error("saveProduct failed", err);
      return { ok: false, code: "unavailable", error: "تعذر حفظ الصنف" };
    }
  });

export const toggleProduct = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    z.object({
      id: z.string().min(1),
      field: z.enum(["isAvailable", "isFeatured"]),
      value: z.boolean(),
    }),
  )
  .handler(async ({ context, data }): Promise<FnResult<StudioSnapshot>> => {
    try {
      const sql = await getSql();
      const member = await membershipOf(sql, context.userId);
      if (!member) return { ok: false, code: "not_found", error: "لا يوجد مطعم" };
      if (!canWriteMenu(member.role)) return { ok: false, code: "forbidden", error: "ليست لديك صلاحية" };
      return await sql.transaction(async (tx): Promise<FnResult<StudioSnapshot>> => {
        await lockTenant(tx, member.tenant_id);
        if (data.field === "isAvailable") {
          await tx`update products set is_available = ${data.value}, updated_at = now() where id = ${data.id} and tenant_id = ${member.tenant_id}`;
        } else {
          const wasFeatured = await isCurrentlyFeatured(tx, member.tenant_id, data.id);
          if (data.value && !wasFeatured && (await featuredCount(tx, member.tenant_id, data.id)) >= MAX_FEATURED_ITEMS) {
            return { ok: false, code: "invalid", error: FEATURED_LIMIT_ERROR };
          }
          await tx`update products set is_featured = ${data.value}, updated_at = now() where id = ${data.id} and tenant_id = ${member.tenant_id}`;
          if (data.value && !wasFeatured) await appendFeaturedRank(tx, member.tenant_id, data.id);
          if (!data.value && wasFeatured) await clearFeaturedRank(tx, member.tenant_id, data.id);
        }
        await auditSupport(tx, member, context.userId, "غيّر توفر صنف");
        return { ok: true, data: await loadSnapshot(tx, member.tenant_id, member.role) };
      });
    } catch (err) {
      console.error("toggleProduct failed", err);
      return { ok: false, code: "unavailable", error: "تعذر تحديث الصنف" };
    }
  });

/**
 * Persist the owner's «اختياراتنا» order as featured_rank 1..N. The full
 * featured id list is required (including legacy over-limit items, so the
 * owner can choose which six show) and must match current featured state.
 * Without the migration this fails with a clear message, never silently.
 */
export const reorderFeatured = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ productIds: z.array(z.string().min(1)).max(200) }))
  .handler(async ({ context, data }): Promise<FnResult<StudioSnapshot>> => {
    try {
      const sql = await getSql();
      const member = await membershipOf(sql, context.userId);
      if (!member) return { ok: false, code: "not_found", error: "لا يوجد مطعم" };
      if (!canWriteMenu(member.role)) return { ok: false, code: "forbidden", error: "ليست لديك صلاحية" };
      if (new Set(data.productIds).size !== data.productIds.length) {
        return { ok: false, code: "invalid", error: "ترتيب غير صالح" };
      }
      return await sql.transaction(async (tx): Promise<FnResult<StudioSnapshot>> => {
        await lockTenant(tx, member.tenant_id);
        const current = await tx<{ id: string }>`
          select id from products where tenant_id = ${member.tenant_id} and is_featured = true
        `;
        const currentIds = new Set(current.map((row) => row.id));
        if (currentIds.size !== data.productIds.length || data.productIds.some((id) => !currentIds.has(id))) {
          return { ok: false, code: "conflict", error: "تغيّرت اختياراتنا — حدّث الصفحة ثم رتّب من جديد" };
        }
        if (!(await hasFeaturedRank(tx))) {
          return {
            ok: false,
            code: "unavailable",
            error: "حفظ ترتيب اختياراتنا يحتاج تحديث قاعدة البيانات أولاً — لم يُحفظ الترتيب",
          };
        }
        try {
          for (const [index, id] of data.productIds.entries()) {
            await tx`update products set featured_rank = ${index + 1}, updated_at = now() where id = ${id} and tenant_id = ${member.tenant_id}`;
          }
        } catch (error) {
          if (isMissingFeaturedRank(error)) {
            return {
              ok: false,
              code: "unavailable",
              error: "حفظ ترتيب اختياراتنا يحتاج تحديث قاعدة البيانات أولاً — لم يُحفظ الترتيب",
            };
          }
          throw error;
        }
        await auditSupport(tx, member, context.userId, "رتّب اختياراتنا");
        return { ok: true, data: await loadSnapshot(tx, member.tenant_id, member.role) };
      });
    } catch (err) {
      console.error("reorderFeatured failed", err);
      return { ok: false, code: "unavailable", error: "تعذر حفظ ترتيب اختياراتنا" };
    }
  });

export const deleteProduct = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ context, data }): Promise<FnResult<StudioSnapshot>> => {
    try {
      const sql = await getSql();
      const member = await membershipOf(sql, context.userId);
      if (!member) return { ok: false, code: "not_found", error: "لا يوجد مطعم" };
      if (!canWriteMenu(member.role)) return { ok: false, code: "forbidden", error: "ليست لديك صلاحية" };
      await sql`delete from products where id = ${data.id} and tenant_id = ${member.tenant_id}`;
      await auditSupport(sql, member, context.userId, "حذف صنف");
      return { ok: true, data: await loadSnapshot(sql, member.tenant_id, member.role) };
    } catch (err) {
      console.error("deleteProduct failed", err);
      return { ok: false, code: "unavailable", error: "تعذر حذف الصنف" };
    }
  });


export type MenuOrdering = {
  branchId: string;
  categoryIds: string[];
  productIdsByCategory: Record<string, string[]>;
};

async function assertMenuBranch(sql: Sql, member: MemberRow, branchId: string): Promise<boolean> {
  const rows = await sql`
    select b.id
    from branches b
    where b.id = ${branchId}
      and b.tenant_id = ${member.tenant_id}
      and b.is_active = true
      and (
        ${member.role === "owner" || member.role === "admin"}
        or exists (
          select 1 from member_branch_access mba
          where mba.tenant_id = b.tenant_id
            and mba.user_id = ${member.user_id}
            and mba.branch_id = b.id
        )
        or exists (
          select 1 from tenant_members tm
          where tm.tenant_id = b.tenant_id
            and tm.user_id = ${member.user_id}
            and tm.is_active = true
            and ${branchId} = any(tm.branch_scope)
        )
      )
    limit 1
  `;
  return Boolean(rows[0]);
}

async function loadMenuOrdering(sql: Sql, tenantId: string, branchId: string): Promise<MenuOrdering> {
  const [categoryRows, productRows] = await Promise.all([
    sql<{ id: string }>`
      select c.id from categories c
      left join branch_category_order bco on bco.branch_id = ${branchId} and bco.tenant_id = ${tenantId} and bco.category_id = c.id
      where c.tenant_id = ${tenantId} and c.is_active = true
      order by coalesce(bco.sort_order, c.sort_order), c.created_at, c.id
    `,
    sql<{ id: string; category_id: string | null }>`
      select p.id, p.category_id from products p
      left join branch_product_order bpo on bpo.branch_id = ${branchId} and bpo.tenant_id = ${tenantId} and bpo.product_id = p.id
      where p.tenant_id = ${tenantId}
      order by p.category_id nulls last, coalesce(bpo.sort_order, p.sort_order), p.created_at, p.id
    `,
  ]);
  const productIdsByCategory: Record<string, string[]> = {};
  for (const row of productRows) {
    if (!row.category_id) continue;
    (productIdsByCategory[String(row.category_id)] ??= []).push(String(row.id));
  }
  const categoryIds = categoryRows.map((row) => String(row.id));
  for (const categoryId of categoryIds) productIdsByCategory[categoryId] ??= [];
  return { branchId, categoryIds, productIdsByCategory };
}

export const getMenuOrdering = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(z.object({ branchId: z.string().min(1).max(80) }))
  .handler(async ({ context, data }): Promise<FnResult<MenuOrdering>> => {
    try {
      const sql = await getSql();
      const member = await membershipOf(sql, context.userId);
      if (!member) return { ok: false, code: "not_found", error: "لا يوجد مطعم" };
      if (!(await assertMenuBranch(sql, member, data.branchId))) return { ok: false, code: "forbidden", error: "ليست لديك صلاحية لهذا الفرع" };
      return { ok: true, data: await loadMenuOrdering(sql, member.tenant_id, data.branchId) };
    } catch (err) {
      console.error("getMenuOrdering failed", err);
      return { ok: false, code: "unavailable", error: "تعذر تحميل ترتيب القائمة" };
    }
  });

export const reorderMenu = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({
    branchId: z.string().min(1).max(80),
    type: z.enum(["category", "product"]),
    id: z.string().min(1).max(120),
    direction: z.enum(["up", "down"]),
    categoryId: z.string().min(1).max(120).optional(),
  }))
  .handler(async ({ context, data }): Promise<FnResult<MenuOrdering>> => {
    try {
      const sql = await getSql();
      const member = await membershipOf(sql, context.userId);
      if (!member) return { ok: false, code: "not_found", error: "لا يوجد مطعم" };
      if (!canWriteMenu(member.role)) return { ok: false, code: "forbidden", error: "ليست لديك صلاحية" };
      if (!(await assertMenuBranch(sql, member, data.branchId))) return { ok: false, code: "forbidden", error: "ليست لديك صلاحية لهذا الفرع" };
      const ordering = await loadMenuOrdering(sql, member.tenant_id, data.branchId);
      const direction = data.direction as OrderDirection;
      if (data.type === "category") {
        const categories = ordering.categoryIds.map((id) => ({ id }));
        const moved = moveByDirection(categories, data.id, direction);
        if (moved.every((item, index) => item.id === categories[index]?.id)) return { ok: true, data: ordering };
        for (const item of indexOrder(moved)) {
          await sql`
            insert into branch_category_order (branch_id, tenant_id, category_id, sort_order)
            values (${data.branchId}, ${member.tenant_id}, ${item.id}, ${item.sortOrder})
            on conflict (branch_id, category_id) do update set tenant_id = excluded.tenant_id, sort_order = excluded.sort_order
          `;
        }
      } else {
        if (!data.categoryId) return { ok: false, code: "invalid", error: "التصنيف مطلوب لترتيب الأصناف" };
        if (!ordering.categoryIds.includes(data.categoryId)) return { ok: false, code: "invalid", error: "تصنيف غير صالح" };
        const rows = await sql<{ id: string }>`select id from products where tenant_id = ${member.tenant_id} and category_id = ${data.categoryId}`;
        const existingIds = new Set(rows.map((row) => String(row.id)));
        if (!existingIds.has(data.id)) return { ok: false, code: "not_found", error: "الصنف غير موجود في التصنيف" };
        const products = (ordering.productIdsByCategory[data.categoryId] ?? []).filter((id) => existingIds.has(id)).map((id) => ({ id }));
        for (const id of existingIds) if (!products.some((item) => item.id === id)) products.push({ id });
        const moved = moveByDirection(products, data.id, direction);
        if (moved.every((item, index) => item.id === products[index]?.id)) return { ok: true, data: ordering };
        for (const item of indexOrder(moved)) {
          await sql`
            insert into branch_product_order (branch_id, tenant_id, product_id, sort_order)
            values (${data.branchId}, ${member.tenant_id}, ${item.id}, ${item.sortOrder})
            on conflict (branch_id, product_id) do update set tenant_id = excluded.tenant_id, sort_order = excluded.sort_order
          `;
        }
      }
      await auditSupport(sql, member, context.userId, "أعاد ترتيب القائمة");
      return { ok: true, data: await loadMenuOrdering(sql, member.tenant_id, data.branchId) };
    } catch (err) {
      console.error("reorderMenu failed", err);
      return { ok: false, code: "unavailable", error: "تعذر حفظ ترتيب القائمة" };
    }
  });

export const saveBranch = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    z.object({
      id: z.string().optional(),
      nameAr: z.string().trim().min(1).max(80),
      nameEn: z.string().trim().max(80).optional(),
      slug: z.string().trim().max(63).optional(),
      addressAr: z.string().trim().max(200).optional(),
      addressEn: z.string().trim().max(200).optional(),
      mapsUrl: z.string().trim().max(400).optional(),
      phone: z.string().trim().max(30).optional(),
      isActive: z.boolean().optional(),
      hours: z
        .array(
          z.object({
            weekday: z.number().int().min(0).max(6),
            opensAt: z.string().nullable(),
            closesAt: z.string().nullable(),
            isClosed: z.boolean(),
          }),
        )
        .optional(),
    }),
  )
  .handler(async ({ context, data }): Promise<FnResult<StudioSnapshot>> => {
    try {
      const sql = await getSql();
      const member = await membershipOf(sql, context.userId);
      if (!member) return { ok: false, code: "not_found", error: "لا يوجد مطعم" };
      if (!canWriteSettings(member.role)) return { ok: false, code: "forbidden", error: "ليست لديك صلاحية" };
      const slug = slugify(data.slug || data.nameEn || data.nameAr) || "branch";
      let branchId = data.id;
      if (branchId) {
        await sql`
          update branches set
            name_ar = ${data.nameAr},
            name_en = ${data.nameEn ?? ""},
            slug = ${slug},
            address_ar = ${data.addressAr ?? ""},
            address_en = ${data.addressEn ?? ""},
            maps_url = ${data.mapsUrl ?? ""},
            phone = ${data.phone ?? ""},
            is_active = coalesce(${data.isActive ?? null}, is_active),
            updated_at = now()
          where id = ${branchId} and tenant_id = ${member.tenant_id}
        `;
      } else {
        branchId = newId();
        await sql`
          insert into branches (id, tenant_id, slug, name_ar, name_en, address_ar, address_en, maps_url, phone, is_active)
          values (
            ${branchId}, ${member.tenant_id}, ${slug}, ${data.nameAr}, ${data.nameEn ?? ""},
            ${data.addressAr ?? ""}, ${data.addressEn ?? ""}, ${data.mapsUrl ?? ""}, ${data.phone ?? ""},
            ${data.isActive ?? true}
          )
        `;
      }
      if (data.hours) {
        await sql`delete from branch_hours where branch_id = ${branchId}`;
        for (const hour of data.hours) {
          await sql`
            insert into branch_hours (branch_id, weekday, opens_at, closes_at, is_closed)
            values (${branchId}, ${hour.weekday}, ${hour.opensAt}, ${hour.closesAt}, ${hour.isClosed})
          `;
        }
      }
      await auditSupport(sql, member, context.userId, `حفظ فرع «${data.nameAr}»`);
      return { ok: true, data: await loadSnapshot(sql, member.tenant_id, member.role) };
    } catch (err) {
      console.error("saveBranch failed", err);
      return { ok: false, code: "unavailable", error: "تعذر حفظ الفرع" };
    }
  });

export const deleteBranch = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(z.object({ id: z.string().min(1) }))
  .handler(async ({ context, data }): Promise<FnResult<StudioSnapshot>> => {
    try {
      const sql = await getSql();
      const member = await membershipOf(sql, context.userId);
      if (!member) return { ok: false, code: "not_found", error: "لا يوجد مطعم" };
      if (!canWriteSettings(member.role)) return { ok: false, code: "forbidden", error: "ليست لديك صلاحية" };
      const count = await sql<{ c: number }>`select count(*)::int as c from branches where tenant_id = ${member.tenant_id}`;
      if ((count[0]?.c ?? 0) <= 1) {
        return { ok: false, code: "invalid", error: "يجب الإبقاء على فرع واحد على الأقل" };
      }
      await sql`delete from branches where id = ${data.id} and tenant_id = ${member.tenant_id}`;
      await auditSupport(sql, member, context.userId, "حذف فرع");
      return { ok: true, data: await loadSnapshot(sql, member.tenant_id, member.role) };
    } catch (err) {
      console.error("deleteBranch failed", err);
      return { ok: false, code: "unavailable", error: "تعذر حذف الفرع" };
    }
  });

export const getBranchHours = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(z.object({ branchId: z.string().min(1) }))
  .handler(async ({ context, data }): Promise<FnResult<{ hours: ReturnType<typeof mapHour>[] }>> => {
    try {
      const sql = await getSql();
      const member = await membershipOf(sql, context.userId);
      if (!member) return { ok: false, code: "not_found", error: "لا يوجد مطعم" };
      const owned = await sql`select id from branches where id = ${data.branchId} and tenant_id = ${member.tenant_id} limit 1`;
      if (!owned[0]) return { ok: false, code: "not_found", error: "الفرع غير موجود" };
      const rows = await sql`select * from branch_hours where branch_id = ${data.branchId} order by weekday`;
      return { ok: true, data: { hours: rows.map((r) => mapHour(r as Record<string, unknown>)) } };
    } catch (err) {
      console.error("getBranchHours failed", err);
      return { ok: false, code: "unavailable", error: "تعذر تحميل ساعات العمل" };
    }
  });

export const importProducts = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    z.object({
      rows: z.array(
        z.object({
          nameAr: z.string().trim().min(1).max(120),
          nameEn: z.string().trim().max(120),
          categoryAr: z.string().trim().min(1).max(80),
          categoryEn: z.string().trim().max(80),
          descriptionAr: z.string().trim().max(600),
          descriptionEn: z.string().trim().max(600),
          price: z.number().min(0).max(100000),
          imageUrl: z.string().trim().max(450_000),
          calories: z.number().int().min(0).max(10000).nullable(),
          isFeatured: z.boolean(),
          isAvailable: z.boolean(),
        }),
      ).min(1).max(400),
    }),
  )
  .handler(async ({ context, data }): Promise<FnResult<{ imported: number; featuredSkipped: string[]; snapshot: StudioSnapshot }>> => {
    try {
      const sql = await getSql();
      const member = await membershipOf(sql, context.userId);
      if (!member) return { ok: false, code: "not_found", error: "لا يوجد مطعم" };
      if (!canWriteMenu(member.role)) return { ok: false, code: "forbidden", error: "ليست لديك صلاحية" };

      const catRows = await sql`select * from categories where tenant_id = ${member.tenant_id}`;
      const cats = catRows.map((r) => mapCategory(r as Record<string, unknown>));
      const byName = new Map(cats.map((c) => [c.nameAr.trim(), c]));
      let imported = 0;
      // «اختياراتنا» limit applies to imports too: rows past the remaining
      // capacity are imported un-featured and named in the result, never
      // silently swallowed or silently featured past 6.
      let featuredCapacity = Math.max(0, MAX_FEATURED_ITEMS - (await featuredCount(sql, member.tenant_id)));
      const featuredSkipped: string[] = [];
      const featuredImportedIds: string[] = [];
      let sort = (await sql<{ m: number }>`select coalesce(max(sort_order), 0) as m from products where tenant_id = ${member.tenant_id}`)[0]?.m ?? 0;

      for (const row of data.rows) {
        let cat = byName.get(row.categoryAr.trim());
        if (!cat) {
          const id = newId();
          const maxC = await sql<{ m: number }>`select coalesce(max(sort_order), 0) as m from categories where tenant_id = ${member.tenant_id}`;
          await sql`
            insert into categories (id, tenant_id, sort_order, name_ar, name_en, is_active)
            values (${id}, ${member.tenant_id}, ${(maxC[0]?.m ?? 0) + 10}, ${row.categoryAr}, ${row.categoryEn}, true)
          `;
          cat = {
            id,
            tenantId: member.tenant_id,
            sortOrder: 0,
            nameAr: row.categoryAr,
            nameEn: row.categoryEn,
            isActive: true,
          };
          byName.set(row.categoryAr.trim(), cat);
        }
        sort += 10;
        const productId = newId();
        const featured = row.isFeatured && featuredCapacity > 0;
        if (row.isFeatured && !featured) featuredSkipped.push(row.nameAr);
        if (featured) {
          featuredCapacity -= 1;
          featuredImportedIds.push(productId);
        }
        await sql`
          insert into products (
            id, tenant_id, category_id, sort_order, name_ar, name_en, description_ar, description_en,
            price, image_url, calories, is_available, is_featured
          ) values (
            ${productId}, ${member.tenant_id}, ${cat.id}, ${sort},
            ${row.nameAr}, ${row.nameEn}, ${row.descriptionAr}, ${row.descriptionEn},
            ${row.price}, ${row.imageUrl}, ${row.calories}, ${row.isAvailable}, ${featured}
          )
        `;
        imported += 1;
      }
      // Rank imported picks after existing ones, in file order.
      if (featuredImportedIds.length) {
        let next = await ensureFeaturedRanks(sql, member.tenant_id, featuredImportedIds[0]);
        if (next != null) {
          // ensureFeaturedRanks excluded only the first id; re-rank the rest
          // explicitly so file order wins over category order.
          for (const id of featuredImportedIds) {
            await sql`update products set featured_rank = ${next} where id = ${id} and tenant_id = ${member.tenant_id}`;
            next += 1;
          }
        }
      }
      const snapshot = await loadSnapshot(sql, member.tenant_id, member.role);
      await auditSupport(sql, member, context.userId, `استورد ${imported} صنفاً`);
      return { ok: true, data: { imported, featuredSkipped, snapshot } };
    } catch (err) {
      console.error("importProducts failed", err);
      return { ok: false, code: "unavailable", error: "تعذر استيراد الأصناف" };
    }
  });

export const getOwnerAnalytics = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(z.object({ days: z.union([z.literal(7), z.literal(30)]).optional() }))
  .handler(async ({ context, data }): Promise<FnResult<OwnerAnalytics>> => {
    try {
      const sql = await getSql();
      const member = await membershipOf(sql, context.userId);
      if (!member) return { ok: false, code: "not_found", error: "لا يوجد مطعم" };
      const days = data.days === 30 ? 30 : 7;
      const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

      const rows = await sql<{
        visits: number; views: number; qr: number; wa: number; sessions: number; lang_ar: number; lang_en: number;
        series: Array<{ day: string; visits: number; views: number }>;
        top_products: Array<{ id: string; nameAr: string; nameEn: string; count: number }>;
        by_category: Array<{ id: string; nameAr: string; nameEn: string; count: number }>;
        by_branch: Array<{ id: string; nameAr: string; nameEn: string; count: number }>;
      }>`
        with scoped as materialized (
          select e.event_type, e.session_id, e.lang, e.product_id, e.branch_id, e.created_at
          from menu_events e
          where e.tenant_id = ${member.tenant_id} and e.created_at >= ${since}
        ),
        totals as (
          select
            count(*) filter (where event_type = 'visit')::int as visits,
            count(*) filter (where event_type = 'product_view')::int as views,
            count(*) filter (where event_type = 'qr_scan')::int as qr,
            count(*) filter (where event_type = 'whatsapp')::int as wa,
            count(distinct session_id)::int as sessions,
            count(*) filter (where lang = 'ar')::int as lang_ar,
            count(*) filter (where lang = 'en')::int as lang_en
          from scoped
        ),
        series as (
          select coalesce(jsonb_agg(jsonb_build_object('day', day, 'visits', visits, 'views', views) order by day), '[]'::jsonb) as data
          from (
            select to_char(date_trunc('day', created_at), 'YYYY-MM-DD') as day,
              count(*) filter (where event_type = 'visit')::int as visits,
              count(*) filter (where event_type = 'product_view')::int as views
            from scoped group by 1
          ) s
        ),
        top_products as (
          select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'nameAr', p.name_ar, 'nameEn', p.name_en, 'count', s.count) order by s.count desc, p.id), '[]'::jsonb) as data
          from (
            select product_id, count(*)::int as count from scoped
            where event_type = 'product_view' and product_id is not null
            group by product_id order by count desc, product_id limit 8
          ) s join products p on p.id = s.product_id
        ),
        by_category as (
          select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'nameAr', c.name_ar, 'nameEn', c.name_en, 'count', s.count) order by s.count desc, c.id), '[]'::jsonb) as data
          from (
            select p.category_id, count(*)::int as count
            from scoped e join products p on p.id = e.product_id
            where e.event_type = 'product_view' and p.category_id is not null
            group by p.category_id order by count desc, p.category_id
          ) s join categories c on c.id = s.category_id
        ),
        by_branch as (
          select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'nameAr', b.name_ar, 'nameEn', b.name_en, 'count', s.count) order by s.count desc, b.id), '[]'::jsonb) as data
          from (
            select branch_id, count(*)::int as count from scoped
            where event_type in ('visit', 'qr_scan') and branch_id is not null
            group by branch_id order by count desc, branch_id
          ) s join branches b on b.id = s.branch_id
        )
        select t.visits, t.views, t.qr, t.wa, t.sessions, t.lang_ar, t.lang_en,
          s.data as series, tp.data as top_products, bc.data as by_category, bb.data as by_branch
        from totals t cross join series s cross join top_products tp cross join by_category bc cross join by_branch bb
      `;

      const result = rows[0];
      return { ok: true, data: {
        rangeDays: days, visits: result?.visits ?? 0, uniqueSessions: result?.sessions ?? 0,
        productViews: result?.views ?? 0, qrScans: result?.qr ?? 0, whatsappClicks: result?.wa ?? 0,
        langAr: result?.lang_ar ?? 0, langEn: result?.lang_en ?? 0, series: result?.series ?? [],
        topProducts: result?.top_products ?? [], byCategory: result?.by_category ?? [], byBranch: result?.by_branch ?? [],
      }};
    } catch (err) {
      console.error("getOwnerAnalytics failed", err);
      return { ok: false, code: "unavailable", error: "تعذر تحميل التحليلات" };
    }
  });

export const seedStarterItems = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(
    z.object({
      items: z.array(
        z.object({
          categoryAr: z.string(),
          categoryEn: z.string(),
          nameAr: z.string(),
          nameEn: z.string(),
          price: z.number().min(0),
        }),
      ).max(20),
    }),
  )
  .handler(async ({ context, data }): Promise<FnResult<StudioSnapshot>> => {
    try {
      const sql = await getSql();
      const member = await membershipOf(sql, context.userId);
      if (!member) return { ok: false, code: "not_found", error: "لا يوجد مطعم" };
      const rows: ImportRow[] = data.items.map((item) => ({
        nameAr: item.nameAr,
        nameEn: item.nameEn,
        categoryAr: item.categoryAr,
        categoryEn: item.categoryEn,
        descriptionAr: "",
        descriptionEn: "",
        price: item.price,
        imageUrl: "",
        calories: null,
        isFeatured: false,
        isAvailable: true,
        issues: [],
      }));
      if (rows.length === 0) {
        return { ok: true, data: await loadSnapshot(sql, member.tenant_id, member.role) };
      }
      const catRows = await sql`select * from categories where tenant_id = ${member.tenant_id}`;
      const byName = new Map(
        catRows.map((r) => {
          const c = mapCategory(r as Record<string, unknown>);
          return [c.nameAr.trim(), c] as const;
        }),
      );
      let sort =
        (await sql<{ m: number }>`select coalesce(max(sort_order), 0) as m from products where tenant_id = ${member.tenant_id}`)[0]
          ?.m ?? 0;
      for (const row of rows) {
        let cat = byName.get(row.categoryAr.trim());
        if (!cat) {
          const id = newId();
          const maxC = await sql<{ m: number }>`select coalesce(max(sort_order), 0) as m from categories where tenant_id = ${member.tenant_id}`;
          await sql`
            insert into categories (id, tenant_id, sort_order, name_ar, name_en, is_active)
            values (${id}, ${member.tenant_id}, ${(maxC[0]?.m ?? 0) + 10}, ${row.categoryAr}, ${row.categoryEn}, true)
          `;
          cat = {
            id,
            tenantId: member.tenant_id,
            sortOrder: 0,
            nameAr: row.categoryAr,
            nameEn: row.categoryEn,
            isActive: true,
          };
          byName.set(row.categoryAr.trim(), cat);
        }
        sort += 10;
        await sql`
          insert into products (id, tenant_id, category_id, sort_order, name_ar, name_en, price, is_available, is_featured)
          values (${newId()}, ${member.tenant_id}, ${cat.id}, ${sort}, ${row.nameAr}, ${row.nameEn}, ${row.price}, true, false)
        `;
      }
      await auditSupport(sql, member, context.userId, "عدّل أصناف البداية");
      return { ok: true, data: await loadSnapshot(sql, member.tenant_id, member.role) };
    } catch (err) {
      console.error("seedStarterItems failed", err);
      return { ok: false, code: "unavailable", error: "تعذر إضافة الأصناف" };
    }
  });

export const getOwnerPreviewMenu = createServerFn({ method: "GET" })
  .middleware([authMiddleware])
  .validator(z.object({ branchSlug: z.string().max(63).optional() }))
  .handler(async ({ context, data }) => {
    try {
      const sql = await getSql();
      const member = await membershipOf(sql, context.userId);
      if (!member) return { ok: false as const, code: "not_found" as const, error: "لا يوجد مطعم" };
      const tenants = await sql`select * from tenants where id = ${member.tenant_id} limit 1`;
      if (!tenants[0]) return { ok: false as const, code: "not_found" as const, error: "لا يوجد مطعم" };
      const tenant = mapTenant(tenants[0] as Record<string, unknown>);
      const branchRows = await sql`select * from branches where tenant_id = ${tenant.id} order by created_at`;
      const branches = branchRows.map((r) => mapBranch(r as Record<string, unknown>));
      const branch =
        (data.branchSlug ? branches.find((b) => b.slug === data.branchSlug) : null) ?? branches[0];
      if (!branch) return { ok: false as const, code: "unavailable" as const, error: "لا يوجد فرع" };
      // Preview must match the live menu: same branch category/product
      // ordering as the public query (not bare sort_order), so the
      // «اختياراتنا» rail shows the same items in the same order.
      const [hourRows, catRows, prodRows, offerRows] = await Promise.all([
        sql`select * from branch_hours where branch_id = ${branch.id} order by weekday`,
        sql`
          select c.*, coalesce(bco.sort_order, c.sort_order) as effective_sort_order
          from categories c
          left join branch_category_order bco
            on bco.branch_id = ${branch.id} and bco.tenant_id = ${tenant.id} and bco.category_id = c.id
          where c.tenant_id = ${tenant.id}
          order by coalesce(bco.sort_order, c.sort_order), c.created_at, c.id
        `,
        sql`
          select p.*, coalesce(bpo.sort_order, p.sort_order) as effective_sort_order
          from products p
          left join categories pc on pc.id = p.category_id and pc.tenant_id = ${tenant.id}
          left join branch_category_order bpc
            on bpc.branch_id = ${branch.id} and bpc.tenant_id = ${tenant.id} and bpc.category_id = p.category_id
          left join branch_product_order bpo
            on bpo.branch_id = ${branch.id} and bpo.tenant_id = ${tenant.id} and bpo.product_id = p.id
          where p.tenant_id = ${tenant.id}
          order by coalesce(bpc.sort_order, pc.sort_order) nulls last,
            coalesce(bpo.sort_order, p.sort_order), p.created_at, p.id
        `,
        sql`select id, tenant_id, product_id, offer_type, value, label_ar, label_en, starts_at, ends_at, is_active from product_offers where tenant_id = ${tenant.id} and is_active = true order by created_at desc`.catch(
          (error: unknown) => {
            if ((error as { code?: string })?.code === "42P01") return [];
            throw error;
          },
        ),
      ]);
      const categories = catRows.map((r) => {
        const row = r as Record<string, unknown>;
        return { ...mapCategory(row), sortOrder: Number(row.effective_sort_order ?? row.sort_order ?? 0) };
      });
      const products = prodRows.map((r) => {
        const row = r as Record<string, unknown>;
        return { ...mapProduct(row), sortOrder: Number(row.effective_sort_order ?? row.sort_order ?? 0) };
      });
      const ordered = orderPublicMenuContent(categories, products);
      const productOffers: Record<string, ProductOffer> = {};
      for (const row of offerRows as Array<Record<string, unknown>>) {
        const productId = String(row.product_id);
        if (productOffers[productId]) continue;
        productOffers[productId] = {
          id: String(row.id),
          tenantId: String(row.tenant_id),
          productId,
          offerType: row.offer_type as ProductOffer["offerType"],
          value: row.value == null ? null : Number(row.value),
          labelAr: String(row.label_ar ?? ""),
          labelEn: String(row.label_en ?? ""),
          startsAt: row.starts_at ? new Date(String(row.starts_at)).toISOString() : null,
          endsAt: row.ends_at ? new Date(String(row.ends_at)).toISOString() : null,
          isActive: Boolean(row.is_active),
        };
      }
      return {
        ok: true as const,
        data: {
          tenant,
          branch,
          branches,
          hours: hourRows.map((r) => mapHour(r as Record<string, unknown>)),
          categories: ordered.categories,
          products: ordered.products,
          productOffers,
        },
      };
    } catch (err) {
      console.error("getOwnerPreviewMenu failed", err);
      return { ok: false as const, code: "unavailable" as const, error: "تعذر تحميل المعاينة" };
    }
  });
