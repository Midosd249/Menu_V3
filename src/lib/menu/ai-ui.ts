// Thin server interfaces for the AI UI batches (ب+ج, 2026-12-29).
//
// These functions only consume the existing generateStructuredAi interface
// (which owns provider routing and the per-tenant/user rate limit) — the
// provider core and the import backend are deliberately untouched here.
// Nothing in this file writes AI output anywhere: allergen suggestions
// are returned for explicit owner confirmation, and the confirmation
// endpoint only persists what the owner ticked, item by item.

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { authMiddleware } from "@/lib/auth/middleware";
import { getSql } from "@/lib/db";
import { generateStructuredAi } from "./ai-core";
import type { Role } from "./types";

type Member = { tenant_id: string; role: Role };
type Failure = { ok: false; code: string; error: string };

async function getMember(sql: Awaited<ReturnType<typeof getSql>>, userId: string): Promise<Member | null> {
  const rows = await sql<Member>`select tenant_id, role from tenant_members where user_id = ${userId} and is_active = true order by created_at limit 1`;
  return rows[0] ?? null;
}

const canWriteMenu = (role: Role) => role === "owner" || role === "admin" || role === "editor";
const canConfirm = (role: Role) => role === "owner" || role === "admin";

// ------------------------------------------------- bulk allergens --------

export type AllergenSuggestion = {
  productId: string;
  nameAr: string;
  allergens: string[];
  evidenceAr: string;
};
export type AllergenBulkResult = {
  suggestions: AllergenSuggestion[];
  /** Products the model found no explicit evidence for — left untouched. */
  noEvidenceCount: number;
  /** Products still missing allergen info beyond this batch. */
  remainingCount: number;
  disclaimerAr: string;
};

const allergenBulkSchema = {
  name: "menu_allergens_bulk",
  strict: true,
  schema: {
    type: "object",
    properties: {
      items: {
        type: "array",
        maxItems: 30,
        items: {
          type: "object",
          properties: {
            productId: { type: "string", minLength: 1, maxLength: 80 },
            allergens: { type: "array", items: { type: "string", minLength: 1, maxLength: 40 }, maxItems: 12 },
            evidenceAr: { type: "string", maxLength: 200 },
          },
          required: ["productId", "allergens", "evidenceAr"],
          additionalProperties: false,
        },
      },
    },
    required: ["items"],
    additionalProperties: false,
  },
};

const allergenBulkRuntime = z.object({
  items: z.array(z.object({
    productId: z.string().min(1).max(80),
    allergens: z.array(z.string().trim().min(1).max(40)).max(12),
    evidenceAr: z.string().max(200),
  })).max(30),
});

export const suggestAllergensBulk = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .handler(async ({ context }): Promise<{ ok: true; data: AllergenBulkResult } | Failure> => {
    try {
      const sql = await getSql();
      const member = await getMember(sql, context.userId);
      if (!member) return { ok: false, code: "not_found", error: "لا يوجد حساب مطعم نشط" };
      if (!canWriteMenu(member.role)) return { ok: false, code: "forbidden", error: "ليست لديك صلاحية استخدام مساعد القائمة" };
      const rows = await sql<{ id: string; name_ar: string; name_en: string; description_ar: string; description_en: string }>`
        select id, name_ar, name_en, description_ar, description_en
        from products
        where tenant_id = ${member.tenant_id} and coalesce(trim(allergens), '') = ''
        order by sort_order, created_at
        limit 31
      `;
      const batch = rows.slice(0, 30);
      if (!batch.length) {
        return { ok: true, data: { suggestions: [], noEvidenceCount: 0, remainingCount: 0, disclaimerAr: "كل الأصناف لديها معلومات حساسية مسجلة." } };
      }
      const catalog = batch
        .map((p) => `${p.id} | ${p.name_ar} | ${p.name_en} | ${String(p.description_ar ?? "").slice(0, 220)} | ${String(p.description_en ?? "").slice(0, 220)}`)
        .join("\n");
      const result = await generateStructuredAi({
        sql,
        tenantId: member.tenant_id,
        userId: context.userId,
        operation: "menu.allergens_bulk",
        prompt: `For each menu product below, suggest potential food allergens using ONLY explicit evidence in its name and descriptions. Do not infer hidden ingredients from cuisine type, common recipes, or assumptions. Absence of a mention is not proof of absence: when evidence is insufficient return an empty allergens array for that product. Use common Arabic allergen names and cite the explicit words you relied on in evidenceAr (empty when none). Return every productId exactly once. This is for owner review, not a food-safety guarantee.\n\nProducts (id | Arabic name | English name | Arabic description | English description):\n${catalog}`,
        responseFormat: allergenBulkSchema,
        responseSchema: allergenBulkRuntime,
        maxTokens: 1_400,
        temperature: 0.2,
        systemPrompt: "You are a careful restaurant menu content assistant. Never invent facts or infer ingredients. The restaurant owner is the final approver. Respond only in the requested structured format.",
      });
      if (!result.ok) return result;
      const byId = new Map(batch.map((p) => [String(p.id), p]));
      const seen = new Set<string>();
      const suggestions: AllergenSuggestion[] = [];
      let noEvidenceCount = 0;
      for (const item of result.data.items) {
        const product = byId.get(item.productId);
        if (!product || seen.has(item.productId)) continue;
        seen.add(item.productId);
        const allergens = [...new Set(item.allergens.map((a) => a.trim()).filter(Boolean))].slice(0, 12);
        if (!allergens.length) { noEvidenceCount += 1; continue; }
        suggestions.push({ productId: item.productId, nameAr: product.name_ar, allergens, evidenceAr: item.evidenceAr.trim() });
      }
      noEvidenceCount += batch.length - seen.size;
      return {
        ok: true,
        data: {
          suggestions,
          noEvidenceCount,
          remainingCount: Math.max(0, rows.length - batch.length),
          disclaimerAr: "اقتراحات من نص المنيو فقط، وليست شهادة سلامة غذائية. راجع كل صنف وأكّد بنفسك قبل الحفظ؛ غياب الاقتراح لا يعني خلو الصنف من مسببات الحساسية.",
        },
      };
    } catch (err) {
      console.error("suggestAllergensBulk failed", err);
      return { ok: false, code: "ai_unavailable", error: "تعذر تشغيل اقتراح الحساسية الجماعي الآن. لم يُحفظ أي شيء." };
    }
  });

const confirmSchema = z.object({
  items: z.array(z.object({
    productId: z.string().min(1).max(80),
    allergens: z.array(z.string().trim().min(1).max(40)).min(1).max(12),
  })).min(1).max(30),
});

/**
 * Persist ONLY the allergen lists the owner explicitly confirmed.
 * Products whose allergen field was filled in the meantime are skipped
 * and reported, never overwritten.
 */
export const confirmAllergens = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(confirmSchema)
  .handler(async ({ context, data }): Promise<{ ok: true; data: { updated: string[]; skipped: string[] } } | Failure> => {
    try {
      const sql = await getSql();
      const member = await getMember(sql, context.userId);
      if (!member) return { ok: false, code: "not_found", error: "لا يوجد حساب مطعم نشط" };
      if (!canConfirm(member.role)) return { ok: false, code: "forbidden", error: "تأكيد الحساسية للمالك أو المدير فقط" };
      const updated: string[] = [];
      const skipped: string[] = [];
      await sql.transaction(async (tx) => {
        for (const item of data.items) {
          const value = [...new Set(item.allergens)].join("، ").slice(0, 200);
          const rows = await tx<{ id: string }>`
            update products
            set allergens = ${value}, updated_at = now()
            where id = ${item.productId}
              and tenant_id = ${member.tenant_id}
              and coalesce(trim(allergens), '') = ''
            returning id
          `;
          if (rows[0]) updated.push(item.productId);
          else skipped.push(item.productId);
        }
      });
      return { ok: true, data: { updated, skipped } };
    } catch (err) {
      console.error("confirmAllergens failed", err);
      return { ok: false, code: "unavailable", error: "تعذر حفظ تأكيد الحساسية. لم يتغير شيء — حاول مجدداً." };
    }
  });

// ------------------------------------------------- rating reply draft ----

const ratingReplyInput = z.object({
  rating: z.number().int().min(1).max(5).nullable(),
  comment: z.string().trim().max(600).optional(),
  lang: z.enum(["ar", "en"]),
});

const ratingReplySchema = {
  name: "rating_reply_draft",
  strict: true,
  schema: {
    type: "object",
    properties: { reply: { type: "string", minLength: 1, maxLength: 600 } },
    required: ["reply"],
    additionalProperties: false,
  },
};

/**
 * Draft (never send) a reply to a guest rating. The tenant name comes
 * from the database, not the client; the owner edits and sends manually.
 */
export const draftRatingReply = createServerFn({ method: "POST" })
  .middleware([authMiddleware])
  .validator(ratingReplyInput)
  .handler(async ({ context, data }): Promise<{ ok: true; data: { reply: string } } | Failure> => {
    try {
      const sql = await getSql();
      const member = await getMember(sql, context.userId);
      if (!member) return { ok: false, code: "not_found", error: "لا يوجد حساب مطعم نشط" };
      if (!canConfirm(member.role)) return { ok: false, code: "forbidden", error: "مسودات ردود التقييمات للمالك أو المدير فقط" };
      const tenantRows = await sql<{ name_ar: string; name_en: string }>`select name_ar, name_en from tenants where id = ${member.tenant_id} limit 1`;
      const tenantName = data.lang === "ar" ? tenantRows[0]?.name_ar ?? "" : tenantRows[0]?.name_en || tenantRows[0]?.name_ar || "";
      const result = await generateStructuredAi({
        sql,
        tenantId: member.tenant_id,
        userId: context.userId,
        operation: "guest.rating_reply_draft",
        prompt: `Draft a short, warm reply from the restaurant owner to a guest rating. Language: ${data.lang === "ar" ? "Arabic (natural, professional)" : "English"}. Restaurant name: ${tenantName}. Rating: ${data.rating == null ? "not given" : `${data.rating} of 5`}. Guest comment: ${data.comment ? JSON.stringify(data.comment) : "(none)"}. Rules: thank the guest; if the rating is low, apologize sincerely and invite direct contact; do not invent facts about the visit, dishes, staff, refunds, discounts, or promises; do not mention AI; 2-3 sentences maximum. This is a draft the owner will edit before sending.`,
        responseFormat: ratingReplySchema,
        responseSchema: z.object({ reply: z.string().trim().min(1).max(600) }),
        maxTokens: 300,
        temperature: 0.4,
        systemPrompt: "You draft short restaurant-owner replies to guest ratings. Never invent facts or promises. Respond only in the requested structured format.",
      });
      if (!result.ok) return result;
      return { ok: true, data: { reply: result.data.reply.trim() } };
    } catch (err) {
      console.error("draftRatingReply failed", err);
      return { ok: false, code: "ai_unavailable", error: "تعذر إنشاء مسودة الرد بالذكاء الآن." };
    }
  });
